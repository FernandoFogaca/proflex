import React from 'react';
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ auth: { currentUser: null }, listeners: new Set(), pause: vi.fn(), signOut: vi.fn() }));
vi.mock('../services/firebase', () => ({ auth: m.auth }));
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth, callback) => { m.listeners.add(callback); return () => m.listeners.delete(callback); },
  signOut: m.signOut,
}));
vi.mock('../authentication/PausaGate.jsx', () => ({ usePausaPF: () => m.pause }));
import Header from '../components/Header';

const user = { uid: 'test-user', email: 'user@example.test', emailVerified: true, displayName: 'Profissional de teste' };
function emit(value) {
  m.auth.currentUser = value;
  for (const listener of m.listeners) listener(value);
}
function show() { return render(<MemoryRouter><Header /></MemoryRouter>); }
beforeEach(() => { localStorage.clear(); m.auth.currentUser = null; m.listeners.clear(); vi.clearAllMocks(); });
afterEach(() => { cleanup(); localStorage.clear(); });

describe('ProFlex | navigation header (simulated authentication)', () => {
  it('shows public subscription and login links without clinical navigation', async () => {
    show(); await act(async () => emit(null));
    const nav = within(screen.getByRole('navigation', { name: 'Principal' }));
    expect(nav.getByRole('link', { name: 'Assinar' })).toHaveAttribute('href', '/marketing');
    expect(nav.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login');
    expect(nav.queryByRole('link', { name: 'Agenda' })).not.toBeInTheDocument();
    expect(nav.queryByRole('link', { name: 'Prontuários' })).not.toBeInTheDocument();
  });
  it('shows clinical navigation and an enabled pause button for an authenticated account', async () => {
    localStorage.setItem('pf_logged', '1'); show(); await act(async () => emit(user));
    const nav = within(screen.getByRole('navigation', { name: 'Principal' }));
    for (const [label, href] of [['Início','/dashboard'],['Agenda','/agenda'],['Pacientes','/clientes'],['Compromissos','/compromissos']]) {
      expect(nav.getByRole('link', { name: label })).toHaveAttribute('href', href);
    }
    expect(nav.queryByRole('link', { name: 'Entrar' })).not.toBeInTheDocument();
    expect(nav.getByRole('button', { name: 'Pausar' })).toBeEnabled();
    expect(nav.getByRole('button', { name: 'Sair' })).toBeEnabled();
  });
  it('consolidates patients and records without a duplicate navigation link', async () => {
    localStorage.setItem('pf_logged','1'); show(); await act(async () => emit(user));
    const nav = within(screen.getByRole('navigation', {name:'Principal'}));
    expect(nav.getByRole('link',{name:'Pacientes'})).toHaveAttribute('href','/clientes');
    expect(nav.queryByRole('link',{name:'Prontuários'})).not.toBeInTheDocument();
    fireEvent.click(nav.getByRole('button',{name:'Perfil de Profissional de teste'}));
    expect(nav.getByRole('link',{name:'Minha administração'})).toHaveAttribute('href','/admin-premium');
  });
  it('does not expose private navigation for an unverified session', async () => {
    localStorage.setItem('pf_logged','1'); show(); await act(async () => emit({...user,emailVerified:false}));
    const nav = within(screen.getByRole('navigation',{name:'Principal'}));
    expect(nav.queryByRole('link',{name:'Pacientes'})).not.toBeInTheDocument();
    expect(nav.getByRole('link',{name:'Entrar'})).toBeInTheDocument();
  });
  it('opens and closes the mobile navigation', async () => {
    show(); await act(async () => emit(null));
    expect(screen.queryByRole('navigation', { name: 'Principal no celular' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Abrir menu' }));
    const mobile = within(screen.getByRole('navigation', { name: 'Principal no celular' }));
    expect(mobile.getByRole('link', { name: 'Entrar' })).toHaveAttribute('href', '/login');
    fireEvent.click(screen.getByRole('button', { name: 'Fechar menu' }));
    expect(screen.queryByRole('navigation', { name: 'Principal no celular' })).not.toBeInTheDocument();
  });
});
