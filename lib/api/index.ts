// Barrel: every API function and type is re-exported here, so `import { x } from '@/lib/api'` keeps working.
// New code can import from the focused file instead, e.g. `@/lib/api/league`.

export * from './core';
export * from './matches';
export * from './club';
export * from './referee';
export * from './league';
export * from './plans';
export * from './ads';
export * from './payments';
export * from './admin';
export * from './lineups';
export * from './auth';
export * from './player';
export * from './dashboard';
export * from './bids';
export * from './revenue';
export * from './reports';
export * from './advertiser';
export * from './user';
export * from './privacy';
