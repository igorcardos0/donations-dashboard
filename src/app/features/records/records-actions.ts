import { Injectable, inject } from '@angular/core';
import { toast } from '@spartan-ng/brain/sonner';
import { HlmDialogService } from '@spartan-ng/helm/dialog';
import { firstValueFrom } from 'rxjs';
import type { DispatchResult, IshLunaRecord, RecordsQueryParams } from '@core/models';
import { RecordsApi } from '@core/api-services/records.api';
import { toApiError } from '@core/api/api-error';
import { ProjectContext } from '@core/project/project-context';
import { parseAmount } from '@domain/amount';
import { downloadCsv } from '@domain/csv';
import { todaySp } from '@domain/dates';
import { phoneDigits } from '@domain/phone';
import { sendStatusLabel } from '@domain/record-rules';
import { ConfirmService } from '@shared/ui/confirm-dialog';
import { COLUMNS, COLUMN_BY_ID } from './columns';
import { MarkPaidDialog, type MarkPaidResult } from './mark-paid-dialog';
import { RecordsStore } from './records.store';

const EXPORT_PAGE_SIZE = 200;
const EXPORT_MAX_PAGES = 200;

/** Ações sobre registros (porta do fluxo "Pagou / Enviar" e exportação do painel antigo). */
@Injectable()
export class RecordsActions {
  private readonly api = inject(RecordsApi);
  private readonly store = inject(RecordsStore);
  private readonly ctx = inject(ProjectContext);
  private readonly dialog = inject(HlmDialogService);
  private readonly confirm = inject(ConfirmService);

  private get slug(): string {
    return this.ctx.slug()!;
  }

  /** Marca como pago e dispara o envio. Se o envio falhar, o pagamento continua salvo. */
  async markPaid(record: IshLunaRecord): Promise<IshLunaRecord | null> {
    const ref = this.dialog.open<MarkPaidResult | undefined, { record: IshLunaRecord }>(MarkPaidDialog, {
      context: { record },
      contentClass: 'sm:max-w-md',
    });
    const result = await firstValueFrom(ref.closed$);
    if (!result) return null;
    let saved: IshLunaRecord;
    try {
      saved = await firstValueFrom(this.api.markPayment(this.slug, record.leadId, result.amount, result.phone));
      this.store.patchRecord(saved);
    } catch (err) {
      toast.error(`Não foi possível marcar como pago: ${toApiError(err).message}`);
      return null;
    }
    try {
      const sent = await firstValueFrom(this.api.dispatch(this.slug, record.leadId));
      this.toastDispatch(sent, 'Pagamento salvo');
    } catch (err) {
      toast.warning(`Pagamento salvo, mas o envio falhou: ${toApiError(err).message}`);
    }
    this.store.records.refresh();
    return saved;
  }

  /** Envia o que ainda não foi enviado (o backend não reenvia o que já foi). */
  async dispatch(record: IshLunaRecord): Promise<void> {
    try {
      const sent = await firstValueFrom(this.api.dispatch(this.slug, record.leadId));
      this.toastDispatch(sent, 'Envio concluído');
      this.store.records.refresh();
    } catch (err) {
      toast.error(`Não foi possível enviar: ${toApiError(err).message}`);
    }
  }

  async editField(record: IshLunaRecord, field: 'amount' | 'phone', raw: string): Promise<void> {
    const fields: { amount?: number; phone?: string | null } = {};
    if (field === 'amount') {
      const value = parseAmount(raw);
      if (value == null || value <= 0) {
        toast.error('Valor inválido. Use o formato 50,00.');
        return;
      }
      fields.amount = value;
    } else {
      fields.phone = phoneDigits(raw) || null;
    }
    try {
      const saved = await firstValueFrom(this.api.updateFields(this.slug, record.leadId, fields));
      this.store.patchRecord(saved);
      toast.success(field === 'amount' ? 'Valor atualizado.' : 'Telefone atualizado.');
    } catch (err) {
      toast.error(toApiError(err).message);
    }
  }

  async deleteSelected(): Promise<void> {
    const ids = [...this.store.selection()];
    if (!ids.length) return;
    const ok = await this.confirm.ask({
      title: `Excluir ${ids.length} registro${ids.length > 1 ? 's' : ''}?`,
      description: 'Os payloads de webhook desses registros também serão apagados. Esta ação não pode ser desfeita.',
      confirmLabel: 'Excluir',
      destructive: true,
      typeToConfirm: ids.length > 20 ? this.slug : null,
    });
    if (!ok) return;
    try {
      const deleted = await firstValueFrom(this.api.remove(this.slug, ids));
      toast.success(`${deleted} registro${deleted === 1 ? '' : 's'} excluído${deleted === 1 ? '' : 's'}.`);
      this.store.clearSelection();
      this.store.records.refresh();
      this.store.facets.refresh();
    } catch (err) {
      toast.error(`Não foi possível excluir: ${toApiError(err).message}`);
    }
  }

  /** CSV (";" + BOM) com o filtro atual (páginas de 200) ou tudo do projeto (até 5.000). */
  async export(scope: 'filtered' | 'all' | 'selected', columns: 'visible' | 'all'): Promise<void> {
    const cols = columns === 'visible'
      ? this.store.columns().visible.map((id) => COLUMN_BY_ID.get(id)!).filter(Boolean)
      : COLUMNS.filter((c) => !c.fixed);
    let cancelled = false;
    const id = toast.loading('Preparando a exportação…', { action: { label: 'Cancelar', onClick: () => (cancelled = true) } });
    try {
      let records: IshLunaRecord[] = [];
      if (scope === 'selected') {
        const ids = this.store.selection();
        records = this.store.rows().filter((r) => ids.has(r.leadId));
      } else if (scope === 'all') {
        const res = await firstValueFrom(this.api.all(this.slug, 5000));
        records = res.records;
        if (res.total > records.length) toast.info(`O projeto tem ${res.total} registros; o arquivo traz os ${records.length} mais recentes.`);
      } else {
        const base = this.store.baseParams();
        if (!base) throw new Error('Filtros ainda carregando.');
        for (let page = 1; page <= EXPORT_MAX_PAGES && !cancelled; page++) {
          const res = await firstValueFrom(
            this.api.query(this.slug, { ...(base as RecordsQueryParams), page, pageSize: EXPORT_PAGE_SIZE, includeFacets: false }),
          );
          records.push(...res.records);
          toast.loading(`Exportando… ${records.length} de ${res.total}`, { id, action: { label: 'Cancelar', onClick: () => (cancelled = true) } });
          if (records.length >= res.total || !res.records.length) break;
        }
      }
      if (cancelled) {
        toast.info('Exportação cancelada.', { id });
        return;
      }
      const name = `doacoes_${this.slug}_${scope === 'all' ? 'todos' : scope === 'selected' ? 'selecionados' : 'filtro'}_${todaySp(Date.now())}.csv`;
      downloadCsv(
        name,
        cols.map((c) => c.label),
        records.map((r) => cols.map((c) => c.csv(r))),
      );
      toast.success(`${records.length} registros exportados.`, { id, description: name });
    } catch (err) {
      toast.error(`Falha na exportação: ${toApiError(err).message}`, { id });
    }
  }

  private toastDispatch(sent: DispatchResult, prefix: string): void {
    const text = `Utmify: ${sendStatusLabel(sent.utmify)} · Meta: ${sendStatusLabel(sent.capi)}`;
    const failed = sent.utmify === 'failed' || sent.capi === 'failed';
    (failed ? toast.warning : toast.success)(`${prefix}. ${text}`, { description: `Domínio: ${sent.domain}` });
  }
}
