import { authHandlers } from './auth';
import { funnelHandlers } from './funnels';
import { metricsHandlers } from './metrics';
import { miscHandlers } from './misc';
import { recordHandlers } from './records';
import { userHandlers } from './users';

export const buildHandlers = () => [...authHandlers(), ...userHandlers(), ...funnelHandlers(), ...recordHandlers(), ...metricsHandlers(), ...miscHandlers()];
