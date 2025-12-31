import { db, auth } from './firebase-config.js';
import { collection, getDocs, updateDoc, doc, getDoc, query, where } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";

// Variables para zoom
let currentZoom = 1;

// Verifica autenticación y permisos de admin
let userCargo = null; // <-- Agrega esta variable global

onAuthStateChanged(auth, async (user) => {
  if (!user) {
    window.location.href = "login.html";
  } else {
    try {
      const adminDocRef = doc(db, "PLACEHOLDER", user.email);
      const adminDoc = await getDoc(adminDocRef);
      if (!adminDoc.exists()) {
        await auth.signOut();
        window.location.href = "login.html";
      } else {
        userCargo = adminDoc.data().cargo || null;
        cargarAutorizacionesHoy();
        if (userCargo === 'trabajador') {
          document.getElementById("eliminar-rango-btn").style.display = "none";
        }
      }
    } catch (error) {
      await auth.signOut();
      window.location.href = "login.html";
    }
  }
});

// Función para obtener la fecha actual en Lima-Perú (GMT-5)
function getFechaLimaHoy() {
  const now = new Date();
  // Convertir a hora Lima (GMT-5)
  const utc = now.getTime() + (now.getTimezoneOffset() * 60000);
  const lima = new Date(utc - (5 * 60 * 60 * 1000));
  return lima.toISOString().slice(0, 10); // yyyy-mm-dd
}

/* // Deshabilita todos los clientes si es un nuevo día
async function deshabilitarTodosSiEsNuevoDia() {
  const lastReset = localStorage.getItem('lastReset');
  const hoy = getFechaLimaHoy();
  if (lastReset !== hoy) {
    // Deshabilitar todos los clientes
    const clientesSnap = await getDocs(collection(db, "PLACEHOLDER"));
    for (const docSnap of clientesSnap.docs) {
      await updateDoc(doc(db, "PLACEHOLDER", docSnap.id), { habilitado: false });
    }
    localStorage.setItem('lastReset', hoy);
  }
} */

// Cargar autorizaciones del día seleccionado y ordenarlas por fecha ascendente
async function cargarAutorizacionesHoy(fechaFiltro = null, nombreFiltro = "") {
  const tbody = document.querySelector("#clientes-table tbody");
  tbody.innerHTML = "<tr><td colspan='4'>Cargando...</td></tr>";
  let fechaHoy = fechaFiltro || getFechaLimaHoy();
  const clientesSnap = await getDocs(collection(db, "PLACEHOLDER"));
  let registros = [];
  clientesSnap.forEach(docSnap => {
    const data = docSnap.data();
    if (data.fecha && data.fecha.startsWith(fechaHoy)) {
      if (nombreFiltro && !data.nombre.toLowerCase().includes(nombreFiltro.toLowerCase())) return;
      registros.push({ ...data, id: docSnap.id });
    }
  });
  registros.sort((a, b) => a.fecha.localeCompare(b.fecha));
  tbody.innerHTML = "";
  if (registros.length === 0) {
    tbody.innerHTML = "<tr><td colspan='4'>No hay autorizaciones para esta fecha.</td></tr>";
    return;
  }
  registros.forEach(data => {
    const tr = document.createElement("tr");
    const tdNombre = document.createElement("td");
    tdNombre.textContent = data.nombre || data.id;
    tdNombre.setAttribute('data-label', 'Cliente');
    const tdEstado = document.createElement("td");
    tdEstado.textContent = data.habilitado ? "Habilitado" : "Deshabilitado";
    tdEstado.setAttribute('data-label', 'Estado');
    const tdImagen = document.createElement("td");
    tdImagen.setAttribute('data-label', 'Imagen Transferencia');
    if (data.imagenURL) {
      const btnVer = document.createElement("button");
      btnVer.textContent = "Ver Imagen";
      btnVer.className = "ver-imagen";
      btnVer.onclick = () => mostrarImagen(data.imagenURL);
      tdImagen.appendChild(btnVer);
    } else {
      tdImagen.textContent = "Sin imagen";
    }
    const tdAcciones = document.createElement("td");
    tdAcciones.setAttribute('data-label', 'Acciones');
    const btnHabilitar = document.createElement("button");
    btnHabilitar.textContent = "Habilitar";
    btnHabilitar.className = "habilitar";
    btnHabilitar.disabled = !!data.habilitado;
    btnHabilitar.onclick = async () => {
      await updateDoc(doc(db, "PLACEHOLDER", data.correo), { habilitado: true });
      await updateDoc(doc(db, "PLACEHOLDER", data.id), { habilitado: true });
      tdEstado.textContent = "Habilitado";
      btnHabilitar.disabled = true;
      btnDeshabilitar.disabled = false;
    };
    const btnDeshabilitar = document.createElement("button");
    btnDeshabilitar.textContent = "Deshabilitar";
    btnDeshabilitar.className = "deshabilitar";
    btnDeshabilitar.disabled = !data.habilitado;
    btnDeshabilitar.onclick = async () => {
      await updateDoc(doc(db, "PLACEHOLDER", data.correo), { habilitado: false });
      await updateDoc(doc(db, "PLACEHOLDER", data.id), { habilitado: false });
      tdEstado.textContent = "Deshabilitado";
      btnHabilitar.disabled = false;
      btnDeshabilitar.disabled = true;
    };
    tdAcciones.appendChild(btnHabilitar);
    tdAcciones.appendChild(btnDeshabilitar);
    tr.appendChild(tdNombre);
    tr.appendChild(tdEstado);
    tr.appendChild(tdImagen);
    tr.appendChild(tdAcciones);
    tbody.appendChild(tr);
    // Botón Eliminar
    if (userCargo !== 'trabajador') { // <-- Solo si NO es trabajador
      const btnEliminar = document.createElement("button");
      btnEliminar.textContent = "Eliminar";
      btnEliminar.className = "eliminar";
      btnEliminar.onclick = async () => {
          if (confirm("¿Seguro que deseas eliminar este registro?")) {
              await deleteDoc(doc(db, "PLACEHOLDER", data.id));
              cargarAutorizacionesHoy();
          }
      };
      tdAcciones.appendChild(btnEliminar);
    }
  });
}

// Cargar todos los clientes (solo al presionar el botón)
let tablaVisible = false;
// Cambia también para la tabla de todos los clientes:
document.getElementById("ver-todos-btn").onclick = async function() {
  const tabla = document.getElementById("todos-clientes-table");
  const titulo = document.getElementById("todos-clientes-title");
  tablaVisible = !tablaVisible;
  tabla.style.display = tablaVisible ? "table" : "none";
  titulo.style.display = tablaVisible ? "block" : "none";
  if (tablaVisible) {
    const tbody = tabla.querySelector("tbody");
    tbody.innerHTML = "<tr><td colspan='4'>Cargando...</td></tr>";
    const clientesSnap = await getDocs(collection(db, "PLACEHOLDER"));
    tbody.innerHTML = "";
    clientesSnap.forEach(docSnap => {
      const data = docSnap.data();
      const tr = document.createElement("tr");
      const tdCorreo = document.createElement("td");
      tdCorreo.textContent = docSnap.id;
      tdCorreo.setAttribute('data-label', 'Correo');
      const tdNombre = document.createElement("td");
      tdNombre.textContent = data.nombre || "";
      tdNombre.setAttribute('data-label', 'Nombre');
      const tdEstado = document.createElement("td");
      tdEstado.textContent = data.habilitado ? "Habilitado" : "Deshabilitado";
      tdEstado.setAttribute('data-label', 'Estado');
      const tdAcciones = document.createElement("td");
      tdAcciones.setAttribute('data-label', 'Acciones');
      const btnHabilitar = document.createElement("button");
      btnHabilitar.textContent = "Habilitar";
      btnHabilitar.className = "habilitar";
      btnHabilitar.disabled = !!data.habilitado;
      btnHabilitar.onclick = () => cambiarEstado(docSnap.id, true, true);
      const btnDeshabilitar = document.createElement("button");
      btnDeshabilitar.textContent = "Deshabilitar";
      btnDeshabilitar.className = "deshabilitar";
      btnDeshabilitar.disabled = !data.habilitado;
      btnDeshabilitar.onclick = () => cambiarEstado(docSnap.id, false, true);
      tdAcciones.appendChild(btnHabilitar);
      tdAcciones.appendChild(btnDeshabilitar);
      tr.appendChild(tdCorreo);
      tr.appendChild(tdNombre);
      tr.appendChild(tdEstado);
      tr.appendChild(tdAcciones);
      tbody.appendChild(tr);
    });
  }
};

// Cambiar estado de habilitación
async function cambiarEstado(clienteId, habilitar, esTodos = false) {
  await updateDoc(doc(db, "PLACEHOLDER", clienteId), {
    habilitado: habilitar
  });
  if (esTodos) {
    document.getElementById("ver-todos-btn").click();
  } else {
    cargarAutorizacionesHoy();
  }
}

// Filtros
document.getElementById("filtrar-btn").onclick = function() {
  const fecha = document.getElementById("filtro-fecha").value;
  const nombre = document.getElementById("filtro-nombre").value;
  cargarAutorizacionesHoy(fecha, nombre);
};

// Modal de imagen con zoom
// Cambios en mostrarImagen para mover los botones de zoom al lateral izquierdo
function mostrarImagen(url) {
    const modal = document.getElementById("imagen-modal");
    const img = document.getElementById("modal-img");
    currentZoom = 1;
    img.style.transform = "scale(1)";
    img.src = url;
    modal.style.display = "flex";
    // Ya no es necesario modificar la posición de los botones aquí
}
document.getElementById("close-modal").onclick = function() {
  document.getElementById("imagen-modal").style.display = "none";
};
document.getElementById("zoom-in").onclick = function() {
  currentZoom += 0.2;
  document.getElementById("modal-img").style.transform = `scale(${currentZoom})`;
};
document.getElementById("zoom-out").onclick = function() {
  if (currentZoom > 0.4) {
    currentZoom -= 0.2;
    document.getElementById("modal-img").style.transform = `scale(${currentZoom})`;
  }
};

// Botón de cerrar sesión
document.getElementById("logout-btn").onclick = async function() {
  await signOut(auth);
  window.location.href = "login.html";
};

// Cerrar modal
document.getElementById("close-modal-eliminar-rango").onclick = () => {
  document.getElementById("modal-eliminar-rango").style.display = "none";
};
document.getElementById("cancelar-eliminar").onclick = () => {
  document.getElementById("modal-eliminar-rango").style.display = "none";
};

// Contar registros en el rango
let registrosAEliminar = [];
document.getElementById("contar-registros").onclick = async () => {
  const desde = document.getElementById("fecha-desde").value;
  const hasta = document.getElementById("fecha-hasta").value;
  if (!desde || !hasta) {
    document.getElementById("cantidad-registros").textContent = "Selecciona ambas fechas.";
    return;
  }
  const snap = await getDocs(collection(db, "PLACEHOLDER"));
  registrosAEliminar = [];
  snap.forEach(docSnap => {
    const data = docSnap.data();
    if (data.fecha) {
      const fechaStr = data.fecha.slice(0, 10);
      if (fechaStr >= desde && fechaStr <= hasta) {
        registrosAEliminar.push(docSnap.id);
      }
    }
  });
  document.getElementById("cantidad-registros").textContent = `Se eliminarán ${registrosAEliminar.length} registros.`;
};

// Eliminar registros
document.getElementById("eliminar-registros").onclick = async () => {
  if (registrosAEliminar.length === 0) {
    alert("No hay registros para eliminar.");
    return;
  }
  if (!confirm(`¿Seguro que deseas eliminar ${registrosAEliminar.length} registros?`)) return;
  for (const id of registrosAEliminar) {
    await deleteDoc(doc(db, "PLACEHOLDER", id));
  }
  alert("Registros eliminados.");
  document.getElementById("modal-eliminar-rango").style.display = "none";
  cargarAutorizacionesHoy();
};
document.getElementById("eliminar-rango-btn").onclick = () => {
  if (userCargo === 'trabajador') return; // <-- Previene abrir modal si es trabajador
  document.getElementById("modal-eliminar-rango").style.display = "block";
  document.getElementById("cantidad-registros").textContent = "";
};


// AÑADE ESTE CÓDIGO A TUS ARCHIVOS JS DE LOS PANELES

document.getElementById("back-to-menu-btn").addEventListener("click", () => {
  window.location.href = "seleccion.html";
});