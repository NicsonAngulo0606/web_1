// CREA ESTE NUEVO ARCHIVO: papelera-originales.js

import { db } from './firebase-config.js';
import { collection, getDocs, doc, updateDoc, query, where } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";

document.getElementById("back-to-menu-btn").addEventListener("click", () => {
  window.location.href = "admin.html";
});

async function cargarPedidosArchivados() {
  try {
    const q = query(collection(db, "PLACEHOLDER"), where("status", "==", "archivado"));
    const querySnapshot = await getDocs(q);

    const tbody = document.querySelector("#pedidos-table tbody");
    const cardsContainer = document.querySelector("#pedidos-cards");
    tbody.innerHTML = "";
    if (cardsContainer) cardsContainer.innerHTML = "";

    const pedidosArray = [];
    querySnapshot.forEach(doc => {
        const pedido = doc.data();
        pedido.id = doc.id;
        pedido.fecha = pedido.fecha?.toDate();
        pedidosArray.push(pedido);
    });

    pedidosArray.sort((a, b) => (b.fecha || 0) - (a.fecha || 0));

    const isMobile = window.innerWidth <= 768;

    if (pedidosArray.length === 0) {
        const mensaje = isMobile ? "<p>La papelera está vacía.</p>" : `<tr><td colspan="5">La papelera está vacía.</td></tr>`;
        (isMobile ? cardsContainer : tbody).innerHTML = mensaje;
        return;
    }

    pedidosArray.forEach(pedido => {
        const productosHtml = pedido.productos.map(p => `<li>${p.nombre} - ${p.cantidad}</li>`).join("");
        const fechaFormateada = pedido.fecha ? pedido.fecha.toLocaleString('es-PE', { hour12: true }) : 'N/A';
        
        let html;
        if (isMobile) {
            // VERSIÓN MÓVIL MEJORADA
            html = `
            <div class="pedido-card">
              <div class="header">
                <span>${pedido.cliente}</span>
                <span>${pedido.fecha ? pedido.fecha.toLocaleDateString('es-PE') : ''}</span>
              </div>
              <div class="details">
                <p><strong>Tipo de Pedido:</strong> ${pedido.tipoPedido}</p> <!-- TIPO DE PEDIDO AÑADIDO -->
                <ul>${productosHtml}</ul>
                <div class="acciones">
                  <button class="restaurar-btn" data-id="${pedido.id}">Restaurar</button>
                </div>
              </div>
            </div>`;
        } else {
            // VERSIÓN DE TABLA MEJORADA
            html = `
            <tr>
              <td>${pedido.cliente}</td>
              <td>${fechaFormateada}</td>
              <td>${pedido.tipoPedido}</td> <!-- TIPO DE PEDIDO AÑADIDO -->
              <td>
                <!-- BOTÓN MOSTRAR/OCULTAR AÑADIDO -->
                <button class="toggle-productos-btn" data-id="${pedido.id}">Mostrar Productos</button>
                <ul class="productos-list" data-id="${pedido.id}">${productosHtml}</ul>
              </td>
              <td><button class="restaurar-btn" data-id="${pedido.id}">Restaurar</button></td>
            </tr>`;
        }
        (isMobile ? cardsContainer : tbody).innerHTML += html;
    });
    
    agregarListenersPapelera();

  } catch (error) {
    console.error("Error al cargar pedidos archivados:", error);
  }
}

function agregarListenersPapelera() {
    // Listener para el botón Restaurar (sin cambios)
    document.querySelectorAll(".restaurar-btn").forEach(btn => {
        btn.addEventListener("click", async (event) => {
            event.stopPropagation(); // Evita que se expanda la tarjeta en móvil
            const id = btn.getAttribute("data-id");
            
            const result = await Swal.fire({
                title: '¿Restaurar pedido?',
                text: 'El pedido volverá al panel principal.',
                icon: 'question',
                showCancelButton: true,
                confirmButtonColor: '#007bff',
                confirmButtonText: 'Sí, restaurar'
            });

            if (result.isConfirmed) {
                await updateDoc(doc(db, "PLACEHOLDER", id), { status: 'activo' });
                Swal.fire('¡Restaurado!', 'El pedido ha vuelto al panel principal.', 'success');
                cargarPedidosArchivados();
            }
        });
    });

    // Listener para expandir tarjetas en móvil (sin cambios)
    document.querySelectorAll(".pedido-card .header").forEach(header => {
        header.addEventListener("click", () => header.parentElement.classList.toggle("expanded"));
    });

    // NUEVO LISTENER para el botón Mostrar/Ocultar Productos
    document.querySelectorAll(".toggle-productos-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        const id = btn.getAttribute("data-id");
        const productosList = document.querySelector(`.productos-list[data-id="${id}"]`);

        if (productosList.classList.contains("visible")) {
          productosList.classList.remove("visible");
          btn.textContent = "Mostrar Productos";
        } else {
          productosList.classList.add("visible");
          btn.textContent = "Ocultar Productos";
        }
      });
    });
}

// Carga inicial
cargarPedidosArchivados();