import { db, auth, doc, getDoc, signOut } from './firebase-config.js';

document.addEventListener('DOMContentLoaded', () => {
  const panel = document.getElementById('panel-autorizacion');
  const btnCerrarSesion = document.getElementById('btn-autorizacion-cerrar');
  const btnEnviarComprobante = document.getElementById('btn-autorizacion-comprobante');
  const container = document.querySelector('.container');
  const cerrarSesionBtn = document.getElementById('cerrar-sesion');

  btnCerrarSesion.addEventListener('click', async () => {
    await signOut(auth);
    window.location.reload();
  });

  btnEnviarComprobante.addEventListener('click', () => {
    window.location.href = 'enviar-imagen.html';
  });

  auth.onAuthStateChanged(async (user) => {
    if (user) {
      // Eliminar o comentar esta línea:
      // if (cerrarSesionBtn) cerrarSesionBtn.style.display = '';
      const docRef = doc(db, 'PLACEHOLDER', user.email);
      const docSnap = await getDoc(docRef);
      if (docSnap.exists() && docSnap.data().habilitado === false) {
        if(container) container.style.display = 'none';
        panel.style.display = 'flex';
      } else {
        if(container) container.style.display = '';
        panel.style.display = 'none';
      }
    } else {
      // Eliminar o comentar esta línea:
      // if (cerrarSesionBtn) cerrarSesionBtn.style.display = 'none';
      if(container) container.style.display = '';
      panel.style.display = 'none';
    }
  });
});