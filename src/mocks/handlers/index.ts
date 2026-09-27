import { authHandlers } from './auth';
import { funnelHandlers } from './funnels';
import { clarityHandlers } from './clarity';
import { metricsHandlers } from './metrics';
import { miscHandlers } from './misc';
import { recordHandlers } from './records';
import { sentinelHandlers } from './sentinel';
import { userHandlers } from './users';

export const buildHandlers = () => [...authHandlers(), ...userHandlers(), ...funnelHandlers(), ...recordHandlers(), ...metricsHandlers(), ...clarityHandlers(), ...sentinelHandlers(), ...miscHandlers()];
