// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { lerPreferenciaSessaoPF, guardarPreferenciaSessaoPF } from '../authentication/preferenciaSessao.js';
const storage = () => { const m = new Map(); return { getItem: k => m.get(k) ?? null, setItem: (k,v) => m.set(k,v), m }; };
describe('ProFlex | session persistence preference', () => {
  it('defaults to session-only persistence on a new browser', () => expect(lerPreferenciaSessaoPF(storage())).toBe(false));
  it('remembers both explicit choices without storing credentials', () => {
    const s = storage(); guardarPreferenciaSessaoPF(true,s); expect(lerPreferenciaSessaoPF(s)).toBe(true);
    guardarPreferenciaSessaoPF(false,s); expect(lerPreferenciaSessaoPF(s)).toBe(false);
    expect([...s.m.values()]).toEqual(['0']);
  });
  it('handles unavailable browser storage safely', () => {
    const s = {getItem(){throw Error('blocked')},setItem(){throw Error('blocked')}};
    expect(lerPreferenciaSessaoPF(s)).toBe(false); expect(()=>guardarPreferenciaSessaoPF(true,s)).not.toThrow();
  });
});
