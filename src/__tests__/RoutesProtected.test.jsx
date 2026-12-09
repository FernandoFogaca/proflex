import React from 'react';
import { act, cleanup, render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({ auth: { currentUser: null }, listeners: new Set(), get: vi.fn() }));
vi.mock('../services/firebase', () => ({ auth: m.auth, db: {} }));
vi.mock('firebase/auth', () => ({
  onAuthStateChanged: (_auth, callback) => { m.listeners.add(callback); return () => m.listeners.delete(callback); },
}));
vi.mock('firebase/firestore', () => ({ doc: (_db, ...path) => path.join('/'), getDocFromServer: m.get }));
import ProtectedRoute from '../authentication/ProtectedRoute';
import OwnerRoute from '../authentication/OwnerRoute';

const verified = { uid: 'test-user', email: 'user@example.test', emailVerified: true };
async function emit(value) {
  await act(async () => {
    m.auth.currentUser = value;
    await Promise.all([...m.listeners].map(listener => listener(value)));
  });
}
function show(path = '/agenda') {
  return render(<MemoryRouter initialEntries={[path]}><Routes>
    <Route path="/login" element={<h1>Destino login</h1>} />
    <Route path="/dashboard" element={<h1>Destino dashboard</h1>} />
    <Route path="/agenda" element={<ProtectedRoute><h1>Conteúdo clínico protegido</h1></ProtectedRoute>} />
    <Route path="/owner-admin" element={<OwnerRoute><h1>Conteúdo exclusivo owner</h1></OwnerRoute>} />
  </Routes></MemoryRouter>);
}
function permissions(role, profileUid = verified.uid) {
  m.get.mockImplementation(async path => {
    if (path === `usuarios/${verified.uid}`) return { exists: () => true, data: () => ({ uid: profileUid, email: verified.email }) };
    if (path === `permissoes/${verified.uid}`) return { exists: () => true, data: () => ({ role }) };
    throw new Error('unexpected path');
  });
}
beforeEach(() => { localStorage.clear(); m.auth.currentUser = null; m.listeners.clear(); m.get.mockReset(); });
afterEach(() => { cleanup(); localStorage.clear(); });

describe('ProFlex | protected clinical routes (simulated authentication)', () => {
  it('withholds protected content while authentication is pending', () => {
    show(); expect(screen.getByRole('status')).toHaveTextContent('Verificando acesso');
    expect(screen.queryByText('Conteúdo clínico protegido')).not.toBeInTheDocument();
  });
  it('redirects an unauthenticated visitor to login after the authentication result', async () => {
    show(); await emit(null); expect(await screen.findByRole('heading', { name: 'Destino login' })).toBeInTheDocument();
    expect(screen.queryByText('Conteúdo clínico protegido')).not.toBeInTheDocument();
  });
  it('redirects an account with an unverified email to login', async () => {
    show(); await emit({ ...verified, emailVerified: false }); expect(await screen.findByRole('heading', { name: 'Destino login' })).toBeInTheDocument();
    expect(screen.queryByText('Conteúdo clínico protegido')).not.toBeInTheDocument();
  });
  it('renders the clinical route only after verified authentication', async () => {
    show(); await emit(verified); expect(await screen.findByRole('heading', { name: 'Conteúdo clínico protegido' })).toBeInTheDocument();
    await emit(null); expect(await screen.findByRole('heading', { name: 'Destino login' })).toBeInTheDocument();
    expect(screen.queryByText('Conteúdo clínico protegido')).not.toBeInTheDocument();
  });
});
describe('ProFlex | owner route (simulated authentication and Firestore)', () => {
  it('redirects a signed-out visitor without consulting administrative records', async () => {
    show('/owner-admin'); await emit(null); expect(await screen.findByRole('heading', { name: 'Destino login' })).toBeInTheDocument();
    expect(m.get).not.toHaveBeenCalled(); expect(screen.queryByText('Conteúdo exclusivo owner')).not.toBeInTheDocument();
  });
  it('denies a normal subscriber access to the owner route', async () => {
    permissions('user'); show('/owner-admin'); await emit(verified);
    expect(await screen.findByRole('heading', { name: 'Destino dashboard' })).toBeInTheDocument();
    expect(screen.queryByText('Conteúdo exclusivo owner')).not.toBeInTheDocument();
  });
  it('allows the owner only when the authenticated identity matches the profile', async () => {
    permissions('owner'); show('/owner-admin'); await emit(verified);
    expect(await screen.findByRole('heading', { name: 'Conteúdo exclusivo owner' })).toBeInTheDocument();
    expect(m.get).toHaveBeenCalledWith('usuarios/test-user'); expect(m.get).toHaveBeenCalledWith('permissoes/test-user');
  });
  it('rejects an owner permission if the account profile has another UID', async () => {
    permissions('owner', 'other-user'); show('/owner-admin'); await emit(verified);
    expect(await screen.findByRole('heading', { name: 'Destino dashboard' })).toBeInTheDocument();
    expect(screen.queryByText('Conteúdo exclusivo owner')).not.toBeInTheDocument();
  });
  it('fails closed if the permission lookup is unavailable', async () => {
    m.get.mockRejectedValue(new Error('simulated unavailable')); show('/owner-admin'); await emit(verified);
    expect(await screen.findByRole('alert')).toHaveTextContent('Não foi possível verificar a permissão administrativa');
    expect(screen.queryByText('Conteúdo exclusivo owner')).not.toBeInTheDocument();
  });
});
