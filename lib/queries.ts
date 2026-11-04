// Cached versions of lookups that several screens share.
import { ensureQuery } from './query';
import { searchBroadcasters, searchClubs, searchLeagues, searchReferees, type BroadcasterOption } from './api';

const SEARCH_TTL = 60_000;
const norm = (q: string) => q.trim().toLowerCase();

/** Broadcaster search (transfer ownership, share lineup). Same text → no second request for a minute. */
export const searchBroadcastersCached = (q: string): Promise<BroadcasterOption[]> =>
  ensureQuery(`search:broadcasters:${norm(q)}`, () => searchBroadcasters(q), SEARCH_TTL);

export const searchClubsCached = (q: string) =>
  ensureQuery(`search:clubs:${norm(q)}`, () => searchClubs(q), SEARCH_TTL);

export const searchLeaguesCached = (q: string) =>
  ensureQuery(`search:leagues:${norm(q)}`, () => searchLeagues(q), SEARCH_TTL);

export const searchRefereesCached = (q: string) =>
  ensureQuery(`search:referees:${norm(q)}`, () => searchReferees(q), SEARCH_TTL);
