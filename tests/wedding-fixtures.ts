import type { Idea, Guest } from '../worker/wedding';

export const A = '11111111-1111-4111-8111-111111111111';
export const B = '22222222-2222-4222-8222-222222222222';
export const C = '33333333-3333-4333-8333-333333333333';
export const D = '44444444-4444-4444-8444-444444444444';
export const T1 = '2027-01-01T10:00:00.000Z';
export const T2 = '2027-01-02T10:00:00.000Z';
export const T3 = '2027-01-03T10:00:00.000Z';
export const idea = (id: string, o: Partial<Idea> = {}): Idea =>
  ({ id, topic: 'venue', title: `Idea ${id.slice(0, 2)}`, note: '', link: '', colours: [], at: T1, ...o });
export const guest = (id: string, o: Partial<Guest> = {}): Guest =>
  ({ id, name: `Guest ${id.slice(0, 2)}`, group: 'friends', side: 'both', sure: 'must', note: '', at: T1, ...o });
