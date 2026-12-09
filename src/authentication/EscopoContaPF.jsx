import { Fragment, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { auth } from '../services/firebase.js';
import { uidVerificadoPF } from './escopoConta.js';
import CarregamentoPF from '../components/CarregamentoPF.jsx';

// A troca de conta desmonta o contexto e as telas anteriores, inclusive formulários.
export default function EscopoContaPF({ children }) {
  const [estado, setEstado] = useState({ pronto: false, uid: null });
  useEffect(() => {
    let ativo = true;
    const unsub = onAuthStateChanged(auth, user => {
      if (ativo) setEstado({ pronto: true, uid: uidVerificadoPF(user) });
    });
    return () => { ativo = false; unsub(); };
  }, []);
  if (!estado.pronto || uidVerificadoPF(auth.currentUser) !== estado.uid) {
    return <div className="container py-4"><CarregamentoPF texto="Verificando sua conta" /></div>;
  }
  return <Fragment key={estado.uid ? `conta:${estado.uid}` : 'sem-conta'}>{children(estado.uid)}</Fragment>;
}
