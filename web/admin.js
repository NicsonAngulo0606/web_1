import { db, auth, signOut } from './firebase-config.js';
import { collection, getDocs, deleteDoc, doc, updateDoc, getDoc, query, where } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import ExcelJS from "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/+esm";


// Utilidad para convertir índice de columna a letra de Excel
function getExcelColumnLetter(colIndex) {
    let letter = '';
    while (colIndex >= 0) {
        letter = String.fromCharCode((colIndex % 26) + 65) + letter;
        colIndex = Math.floor(colIndex / 26) - 1;
    }
    return letter;
}
// Cerrar sesión
document.getElementById("logout-btn").addEventListener("click", async () => {
  try {
    await signOut(auth);
    window.location.href = "login.html";
  } catch (error) {
    console.error("Error al cerrar sesión:", error);
  }
});

// Función para actualizar los contadores de pedidos facturados y no facturados
function actualizarContadores() {
  const pedidos = document.querySelectorAll(".facturado-checkbox");
  let totalPedidos = pedidos.length;
  let pedidosFacturados = 0;
  let pedidosNoFacturados = 0;

  pedidos.forEach((checkbox) => {
    if (checkbox.checked) {
      pedidosFacturados++;
    } else {
      pedidosNoFacturados++;
    }
  });

  // Actualizar los contadores en la interfaz
  document.getElementById("total-pedidos").textContent = totalPedidos;
  document.getElementById("pedidos-facturados").textContent = pedidosFacturados;
  document.getElementById("pedidos-no-facturados").textContent = pedidosNoFacturados;
}

// Cargar pedidos
async function cargarPedidos(filtroNombre = "", fechaInicio = null, fechaFin = null, filtroTipoPedido = "") {
  try {
    // Construir la consulta de Firestore con filtros
    let pedidosRef = collection(db, "PLACEHOLDER");
    // CAMBIO CLAVE 1: El filtro base ahora siempre incluye status == 'activo'
    let filtros = [where("status", "==", "activo")];

    // Filtrar por fecha si se especifica
    if (fechaInicio) {
      filtros.push(where("fecha", ">=", fechaInicio));
    }
    if (fechaFin) {
      filtros.push(where("fecha", "<=", fechaFin));
    }

    // Filtrar por tipo de pedido si se especifica
    if (filtroTipoPedido) {
      filtros.push(where("tipoPedido", "==", filtroTipoPedido));
    }

    let consulta;
    if (filtros.length > 1) {
      consulta = query(pedidosRef, ...filtros);
    } else {
      // Si no hay filtros, solo mostrar los pedidos del día actual
      const hoy = new Date();
      const hoyInicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
      const hoyFin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
      
      // CAMBIO CLAVE 2: La consulta por defecto también incluye el filtro de 'status'
      consulta = query(
        pedidosRef,
        where("status", "==", "activo"), 
        where("fecha", ">=", hoyInicio),
        where("fecha", "<", hoyFin)
      );
    }

    const querySnapshot = await getDocs(consulta);
    const tbody = document.querySelector("#pedidos-table tbody");
    const cardsContainer = document.querySelector("#pedidos-cards");

    // Limpiar contenedores
    tbody.innerHTML = "";
    if (cardsContainer) cardsContainer.innerHTML = "";

    // Inicializar contadores
    let totalPedidos = 0;
    let pedidosFacturados = 0;
    let pedidosNoFacturados = 0;

    // Convertir los pedidos a un array y ordenarlos por fecha y hora
    const pedidosArray = [];
    querySnapshot.forEach((doc) => {
      const pedido = doc.data();
      pedido.id = doc.id;
      pedido.fecha = pedido.fecha?.toDate(); // Convertir a fecha

      // Filtro por nombre (en frontend porque Firestore no soporta contains case-insensitive)
      if (
        filtroNombre &&
        (!pedido.cliente || !pedido.cliente.toLowerCase().includes(filtroNombre.toLowerCase()))
      ) {
        return;
      }
      pedidosArray.push(pedido);
    });

    // Ordenar por fecha y hora (más antiguo primero)
    pedidosArray.sort((a, b) => a.fecha - b.fecha);

    // Verificar si es móvil
    const isMobile = window.innerWidth <= 768;  

    if (isMobile) {
      // Generar tarjetas para móviles
      pedidosArray.forEach((pedido) => {
        const fechaPedido = pedido.fecha;

        // Aplicar filtros adicionales (nombre, tipo de pedido, etc.)
        if (
          (filtroNombre && !pedido.cliente.toLowerCase().includes(filtroNombre.toLowerCase())) ||
          (filtroTipoPedido && pedido.tipoPedido !== filtroTipoPedido)
        ) {
          return; // Saltar pedidos que no coincidan con los filtros
        }

        // Actualizar contadores
        totalPedidos++;
        if (pedido.facturado) {
          pedidosFacturados++;
        } else {
          pedidosNoFacturados++;
        }

        // Verificar si el cliente es un "DELIVERY"
        const esDelivery = pedido.cliente.includes("DELIVERY");

        const card = document.createElement("div");
card.classList.add("pedido-card");

card.innerHTML = `
  <div class="header">
    <span>${pedido.cliente}</span>
    <span>${pedido.fecha.toLocaleTimeString()}</span>
  </div>
  <div class="details">
    <p><strong>Tipo de Pedido:</strong> ${pedido.tipoPedido}</p>
    <ul>
      ${pedido.productos.map((p) => `<li>${p.nombre} - ${p.cantidad}</li>`).join("")}
    </ul>
    <div class="acciones">
      <label>
        <input type="checkbox" class="facturado-checkbox" data-id="${pedido.id}" ${pedido.facturado ? "checked" : ""}>
        Facturado
      </label>
      <button class="editar-btn" data-id="${pedido.id}">Editar</button> <!-- Botón de edición -->
      <button class="eliminar-btn" data-id="${pedido.id}">Eliminar</button>
      <button class="descargar-pdf-btn" data-id="${pedido.id}">
        ${esDelivery ? "Descargar Excel" : "Descargar PDF"}
      </button>
    </div>
  </div>
`;

        // Manejar la expansión/colapso
        card.addEventListener("click", () => {
          card.classList.toggle("expanded");
        });

        // Agregar evento al checkbox de facturado
        const checkbox = card.querySelector(".facturado-checkbox");
        checkbox.addEventListener("change", async () => {
          const id = checkbox.getAttribute("data-id");
          await updateDoc(doc(db, "PLACEHOLDER", id), {
            facturado: checkbox.checked,
          });
          Swal.fire("¡Actualizado!", "El estado de facturación ha sido actualizado.", "success");
          actualizarContadores(); // Actualizar los contadores después de cambiar el estado
        });

        cardsContainer.appendChild(card);
      });
    } else {
      // Generar tabla para pantallas grandes
      pedidosArray.forEach((pedido) => {
        const fechaPedido = pedido.fecha;

        // Aplicar filtros adicionales (nombre, tipo de pedido, etc.)
        if (
          (filtroNombre && !pedido.cliente.toLowerCase().includes(filtroNombre.toLowerCase())) ||
          (filtroTipoPedido && pedido.tipoPedido !== filtroTipoPedido)
        ) {
          return; // Saltar pedidos que no coincidan con los filtros
        }

        // Actualizar contadores
        totalPedidos++;
        if (pedido.facturado) {
          pedidosFacturados++;
        } else {
          pedidosNoFacturados++;
        }

        // Verificar si el cliente es un "DELIVERY"
        const esDelivery = pedido.cliente.includes("DELIVERY");

        const row = `
  <tr>
    <td>${pedido.cliente}</td>
    <td>${pedido.fecha.toLocaleString()}</td>
    <td>${pedido.tipoPedido}</td>
    <td>
      <button class="toggle-productos-btn" data-id="${pedido.id}">Mostrar Productos</button>
      <ul class="productos-list" data-id="${pedido.id}">
        ${pedido.productos.map((p) => `<li>${p.nombre} - ${p.cantidad}</li>`).join("")}
      </ul>
    </td>
    <td>
      <input type="checkbox" class="facturado-checkbox" data-id="${pedido.id}" ${pedido.facturado ? "checked" : ""}>
    </td>
    <td>
      <button class="editar-btn" data-id="${pedido.id}">Editar</button> <!-- Botón de edición -->
      <button class="eliminar-btn" data-id="${pedido.id}">Eliminar</button>
      <button class="descargar-pdf-btn" data-id="${pedido.id}">
        ${esDelivery ? "Descargar Excel" : "Descargar PDF"}
      </button>
    </td>
  </tr>
`;
tbody.innerHTML += row;
      });
    }

    // Mostrar estadísticas iniciales
    document.getElementById("total-pedidos").textContent = totalPedidos;
    document.getElementById("pedidos-facturados").textContent = pedidosFacturados;
    document.getElementById("pedidos-no-facturados").textContent = pedidosNoFacturados;

    // Agregar eventos a los botones de eliminar
    document.querySelectorAll(".eliminar-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        
        // Usamos Swal para una confirmación más amigable
        const result = await Swal.fire({
          title: '¿Archivar este pedido?',
          text: "El pedido se moverá a la papelera y no será visible aquí.",
          icon: 'warning',
          showCancelButton: true,
          confirmButtonColor: '#3085d6',
          cancelButtonColor: '#d33',
          confirmButtonText: 'Sí, archivar',
          cancelButtonText: 'Cancelar'
        });

        if (result.isConfirmed) {
          try {
            // En lugar de deleteDoc, actualizamos el estado
            await updateDoc(doc(db, "PLACEHOLDER", id), {
              status: 'archivado'
            });
            Swal.fire(
              'Archivado!',
              'El pedido ha sido enviado a la papelera.',
              'success'
            );
            cargarPedidos(); // Recargar la lista para que desaparezca
          } catch (error) {
            console.error("Error al archivar el pedido:", error);
            Swal.fire('Error', 'No se pudo archivar el pedido.', 'error');
          }
        }
      });
    });

    // Agregar eventos a los checkboxes de facturado
    document.querySelectorAll(".facturado-checkbox").forEach((checkbox) => {
      checkbox.addEventListener("change", async () => {
        const id = checkbox.getAttribute("data-id");
        await updateDoc(doc(db, "PLACEHOLDER", id), {
          facturado: checkbox.checked,
        });
        Swal.fire("¡Actualizado!", "El estado de facturación ha sido actualizado.", "success");
        actualizarContadores(); // Actualizar los contadores después de cambiar el estado
      });
    });

    // Agregar eventos a los botones de descargar PDF/Excel
    document.querySelectorAll(".descargar-pdf-btn").forEach((btn) => {
      btn.addEventListener("click", async () => {
        const id = btn.getAttribute("data-id");
        const docRef = doc(db, "PLACEHOLDER", id);
        const docSnap = await getDoc(docRef);

        if (docSnap.exists()) {
          const pedido = docSnap.data();
          pedido.fecha = pedido.fecha?.toDate ? pedido.fecha.toDate() : null; // Convertir a fecha

          // Verificar si el cliente es un "DELIVERY"
          if (pedido.cliente.includes("DELIVERY")) {
            generarExcelDelivery(pedido); // Generar Excel para "DELIVERY"
          } else {
            generarPDF(pedido); // Generar PDF para otros clientes
          }
        } else {
          alert("No se encontró el pedido.");
        }
      });
    });

    // Agregar eventos a los botones de mostrar/ocultar productos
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
  } catch (error) {
    console.error("Error al cargar pedidos:", error);
    if (error.code === "permission-denied" || error.code === "missing-or-insufficient-permissions") {
      // Si no tienes permisos, cerrar sesión y redirigir a login.html
      await auth.signOut();
      window.location.href = "login.html";
    }
  }

  // Al final de cargarPedidos, después de renderizar los pedidos:
  const cargo = localStorage.getItem('cargo');
  if (cargo === 'trabajador') {
    document.querySelectorAll('.eliminar-btn').forEach(btn => btn.style.display = 'none');
    document.querySelectorAll('.editar-btn').forEach(btn => btn.style.display = 'none');
    const deleteRangeBtn = document.getElementById('delete-range-btn');
    if (deleteRangeBtn) deleteRangeBtn.style.display = 'none';
  }

  // Agregar eventos a los botones de editar
  document.querySelectorAll(".editar-btn").forEach((btn) => {
    btn.addEventListener("click", () => {
      const id = btn.getAttribute("data-id");
      window.location.href = `edit-pedido.html?id=${id}`; // Asegúrate de que el ID esté en la URL
    });
  });

}




// Función para generar el PDF
function generarPDF(pedido) {
  // Verificar si el cliente es "DELIVERY"
  if (pedido.cliente.includes("DELIVERY")) {
    generarExcelDelivery(pedido); // Generar el Excel para delivery
    return; // Salir de la función
  }

  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const margin = 10;
  const pageWidth = doc.internal.pageSize.getWidth();
  const columnWidth = (pageWidth - 2 * margin) / 2;
  const lineHeight = 10; // Reducir un poco el espacio entre líneas
  let y = margin;

  // Función para dividir texto en líneas que caben en el ancho
  const splitText = (text, maxWidth) => {
    const words = text.split(' ');
    let lines = [];
    let currentLine = words[0];

    for (let i = 1; i < words.length; i++) {
      const word = words[i];
      const width = doc.getTextWidth(currentLine + ' ' + word);
      if (width < maxWidth) {
        currentLine += ' ' + word;
      } else {
        lines.push(currentLine);
        currentLine = word;
      }
    }
    lines.push(currentLine);
    return lines;
  };

  // Encabezado del PDF
  doc.setFontSize(18);
  doc.text("Detalles del Pedido", margin, y);
  y += lineHeight * 2;

  // Información del cliente
  doc.setFontSize(12);
  doc.text(`Cliente: ${pedido.cliente}`, margin, y);
  y += lineHeight;
  doc.text(`Tipo de Pedido: ${pedido.tipoPedido}`, margin, y);
  y += lineHeight;

  // Fecha y hora
  const fechaHora = pedido.fecha
    ? pedido.fecha.toLocaleString("es-PE", {
        timeZone: "America/Lima",
        hour12: true,
      })
    : "Fecha no disponible";
  doc.text(`Fecha y Hora: ${fechaHora}`, margin, y);
  y += lineHeight * 2;

  // Lista de productos en dos columnas
  let column = 0;
  let x = margin;

  pedido.productos.forEach((producto) => {
    const nombre = producto.nombre;
    const cantidad = producto.cantidad;
    const descripcion = producto.descripcion;

    // Formatear el texto del producto
    const textoProducto = descripcion
      ? `${cantidad} - ${nombre} (${descripcion})`
      : `${cantidad} - ${nombre}`;

    // Dividir el texto en líneas que caben en el ancho
    const lines = splitText(textoProducto, columnWidth - 5); // 5 de margen interno

    // Verificar espacio disponible en la columna actual
    const spaceNeeded = lines.length * lineHeight;
    const spaceAvailable = doc.internal.pageSize.getHeight() - y - margin;

    if (spaceNeeded > spaceAvailable) {
      if (column === 0) {
        // Cambiar a la segunda columna
        column = 1;
        x = margin + columnWidth;
        y = margin + lineHeight * 4; // Ajustar para el encabezado
      } else {
        // Cambiar a una nueva página
        doc.addPage();
        column = 0;
        x = margin;
        y = margin;
      }
    }

    // Escribir cada línea del producto
    lines.forEach((line) => {
      doc.text(line, x, y);
      y += lineHeight;
    });
  });

  // Guardar el PDF
  doc.save(`pedido_${pedido.cliente}.pdf`);
}

// Filtrar pedidos
document.getElementById("filter-btn").addEventListener("click", () => {
  const filtroNombre = document.getElementById("filter-name").value;
  const filtroFechaInicio = document.getElementById("filter-start-date").value;
  const filtroFechaFin = document.getElementById("filter-end-date").value;
  const filtroTipoPedido = document.getElementById("filter-tipo-pedido").value;

  // Convertir las fechas a objetos Date y ajustar las horas
  const fechaInicio = filtroFechaInicio ? new Date(filtroFechaInicio + "T00:00:00") : null;
  const fechaFin = filtroFechaFin ? new Date(filtroFechaFin + "T23:59:59") : null;

  cargarPedidos(filtroNombre, fechaInicio, fechaFin, filtroTipoPedido);
});

// Restablecer filtros
document.getElementById("reset-filters-btn").addEventListener("click", () => {
  document.getElementById("filter-name").value = "";
  document.getElementById("filter-start-date").value = "";
  document.getElementById("filter-end-date").value = "";
  document.getElementById("filter-tipo-pedido").value = "";
  cargarPedidos();
});

// Función para obtener los pedidos visibles en la interfaz
function obtenerPedidosVisibles() {
  const pedidosVisibles = [];
  const isMobile = window.innerWidth <= 768;

  if (isMobile) {
    console.log("Modo móvil detectado. Extrayendo datos de las tarjetas...");
    const cards = document.querySelectorAll(".pedido-card");
    console.log(`Número de tarjetas encontradas: ${cards.length}`);

    cards.forEach((card) => {
      // Extraer el ID del pedido
      const id = card.querySelector(".facturado-checkbox")?.getAttribute("data-id");

      // Extraer el nombre del cliente
      const cliente = card.querySelector(".header span:first-child")?.textContent.trim();

      // Extraer la fecha (segundo span dentro del header)
      const fechaTexto = card.querySelector(".header span:last-child")?.textContent.trim();
      const fecha = new Date(fechaTexto);

      // Extraer el tipo de pedido (eliminando el <strong> y el espacio inicial)
      const tipoPedidoParrafo = card.querySelector(".details p");
      if (tipoPedidoParrafo) {
        // Clonar el párrafo para no modificar el DOM original
        const clone = tipoPedidoParrafo.cloneNode(true);
        // Eliminar el <strong> del clon
        const strong = clone.querySelector("strong");
        if (strong) {
          strong.remove();
        }
        // Obtener el texto restante y eliminar el espacio inicial
        const tipoPedido = clone.textContent.trim();
        console.log("Tipo de pedido extraído:", tipoPedido);

        // Extraer los productos
        const productos = [];
        const productosList = card.querySelectorAll(".details ul li");
        productosList.forEach((li) => {
          const [nombre, cantidad] = li.textContent.split(" - ");
          productos.push({ nombre: nombre.trim(), cantidad: parseFloat(cantidad.trim()) });
        });

        // Extraer el estado de facturación
        const facturado = card.querySelector(".facturado-checkbox")?.checked;

        // Agregar el pedido a la lista de pedidos visibles
        pedidosVisibles.push({
          id,
          cliente,
          fecha,
          tipoPedido,
          productos,
          facturado,
        });
      }
    });
  } else {
    console.log("Modo escritorio detectado. Extrayendo datos de la tabla...");
    const rows = document.querySelectorAll("#pedidos-table tbody tr");

    rows.forEach((row) => {
      // Extraer el ID del pedido
      const id = row.querySelector(".facturado-checkbox")?.getAttribute("data-id");

      // Extraer el nombre del cliente
      const cliente = row.querySelector("td:first-child")?.textContent.trim();

      // Extraer la fecha
      const fechaTexto = row.querySelector("td:nth-child(2)")?.textContent.trim();
      const fecha = new Date(fechaTexto);

      // Extraer el tipo de pedido
      const tipoPedido = row.querySelector("td:nth-child(3)")?.textContent.trim();

      // Extraer los productos
      const productos = [];
      const productosList = row.querySelectorAll(".productos-list li");
      productosList.forEach((li) => {
        const [nombre, cantidad] = li.textContent.split(" - ");
        productos.push({ nombre: nombre.trim(), cantidad: parseFloat(cantidad.trim()) });
      });

      // Extraer el estado de facturación
      const facturado = row.querySelector(".facturado-checkbox")?.checked;

      // Agregar el pedido a la lista de pedidos visibles
      pedidosVisibles.push({
        id,
        cliente,
        fecha,
        tipoPedido,
        productos,
        facturado,
      });
    });
  }

  console.log("Pedidos visibles extraídos:", pedidosVisibles);
  return pedidosVisibles;
}

function formatearDatosParaMovil(pedidosVisibles) {
  const pedidosFormateados = [];

  pedidosVisibles.forEach((pedido) => {
    const pedidoFormateado = {
      id: pedido.id,
      cliente: pedido.cliente,
      fecha: pedido.fecha,
      tipoPedido: pedido.tipoPedido,
      productos: pedido.productos,
      facturado: pedido.facturado,
    };

    pedidosFormateados.push(pedidoFormateado);
  });

  console.log("Datos formateados para móvil:", pedidosFormateados);
  return pedidosFormateados;
}


// REEMPLAZA EL LISTENER DEL BOTÓN '#exportar-excel-btn' EN admin.js

document.getElementById("exportar-excel-btn").addEventListener("click", () => {
  // La función obtenerPedidosVisibles() ya la tienes y funciona perfecto.
  const pedidosVisibles = obtenerPedidosVisibles();
  
  if (pedidosVisibles.length === 0) {
    alert("No hay pedidos visibles para seleccionar.");
    return;
  }
  
  // Llamamos a la función que abre y prepara el modal de selección.
  abrirModalProyectado(pedidosVisibles);
});



// Función para detectar el tamaño de la pantalla y cargar los pedidos
function actualizarVista() {
  const filtroNombre = document.getElementById("filter-name").value;
  const filtroFechaInicio = document.getElementById("filter-start-date").value;
  const filtroFechaFin = document.getElementById("filter-end-date").value;
  const filtroTipoPedido = document.getElementById("filter-tipo-pedido").value;

  // Convertir las fechas a objetos Date
  const fechaInicio = filtroFechaInicio ? new Date(filtroFechaInicio) : null;
  const fechaFin = filtroFechaFin ? new Date(filtroFechaFin) : null;

  cargarPedidos(filtroNombre, fechaInicio, fechaFin, filtroTipoPedido);
}

// Escuchar el evento "resize" para actualizar la vista
/*window.addEventListener("resize", actualizarVista);*/

// Cargar pedidos al iniciar
cargarPedidos();

// Modal para borrar pedidos por rango de fechas
const deleteRangeModal = document.getElementById("delete-range-modal");
const closeModalBtn = document.querySelector(".close-modal");
const deleteRangeBtn = document.getElementById("delete-range-btn");
const confirmDeleteBtn = document.getElementById("confirm-delete-btn");

// Abrir modal
deleteRangeBtn.addEventListener("click", () => {
  deleteRangeModal.style.display = "block";
});

// Cerrar modal
closeModalBtn.addEventListener("click", () => {
  deleteRangeModal.style.display = "none";
});

// Confirmar borrado de pedidos
confirmDeleteBtn.addEventListener("click", async () => {
  const startDate = document.getElementById("modal-start-date").value;
  const endDate = document.getElementById("modal-end-date").value;

  if (!startDate || !endDate) {
    alert("Debes seleccionar ambas fechas.");
    return;
  }

  const fechaInicio = new Date(startDate + "T00:00:00");
  const fechaFin = new Date(endDate + "T23:59:59");
  
  // La consulta ahora debe incluir el status: 'activo' para solo archivar lo visible
  const q = query(collection(db, "PLACEHOLDER"), 
    where("status", "==", "activo"),
    where("fecha", ">=", fechaInicio), 
    where("fecha", "<=", fechaFin)
  );
  const querySnapshot = await getDocs(q);
    
  if (querySnapshot.empty) {
    alert("No hay pedidos activos en ese rango para archivar.");
    return;
  }

  const result = await Swal.fire({
    title: '¿Estás seguro?',
    text: `Vas a archivar ${querySnapshot.size} pedidos. Podrás restaurarlos desde la papelera.`,
    icon: 'warning',
    showCancelButton: true,
    confirmButtonText: 'Sí, archivar todos'
  });

  if (result.isConfirmed) {
    // Usamos Promise.all para archivar todos los documentos en paralelo
    const updatePromises = [];
    querySnapshot.forEach((doc) => {
      updatePromises.push(updateDoc(doc.ref, { status: 'archivado' }));
    });
    
    await Promise.all(updatePromises);

    Swal.fire('¡Archivados!', `${querySnapshot.size} pedidos han sido enviados a la papelera.`, 'success');
    cargarPedidos();
    deleteRangeModal.style.display = "none";
  }
});

// Actualizar el contador de pedidos a borrar
document.getElementById("modal-start-date").addEventListener("change", async () => {
  await actualizarContadorPedidos();
});

document.getElementById("modal-end-date").addEventListener("change", async () => {
  await actualizarContadorPedidos();
});

async function actualizarContadorPedidos() {
  const startDate = document.getElementById("modal-start-date").value;
  const endDate = document.getElementById("modal-end-date").value;

  if (!startDate || !endDate) {
    document.getElementById("delete-count").textContent = "0";
    return;
  }

  const fechaInicio = new Date(startDate + "T00:00:00");
  const fechaFin = new Date(endDate + "T23:59:59");

  try {
    const querySnapshot = await getDocs(query(collection(db, "PLACEHOLDER"), where("fecha", ">=", fechaInicio), where("fecha", "<=", fechaFin)));
    document.getElementById("delete-count").textContent = querySnapshot.size;
  } catch (error) {
    console.error("Error al contar pedidos:", error);
  }
}








// Función para convertir cajas/jabas a kg
function convertirCajasAKg(producto) {
  const nombreProducto = producto.nombre.toLowerCase();
  const cantidad = producto.cantidad;

  // Verificar si el nombre del producto contiene "caja" o "jaba"
  if (nombreProducto.includes("caja") || nombreProducto.includes("jaba")) {
    // Convertir cajas a kg (1 caja = 20 kg)
    return cantidad * 20;
  }

  // Si no contiene "caja" o "jaba", devolver la cantidad original
  return cantidad;
}



// Función para agrupar y sumar productos con el mismo nombre y unidad
function agruparProductos(productos) {
  const productosAgrupados = {};

  productos.forEach((producto) => {
    const clave = `${producto.nombre}-${producto.unidad}`; // Clave única: nombre + unidad
    if (productosAgrupados[clave]) {
      // Si ya existe, sumar la cantidad
      productosAgrupados[clave].cantidad += producto.cantidad;
    } else {
      // Si no existe, agregar el producto
      productosAgrupados[clave] = { ...producto };
    }
  });

  // Convertir el objeto de productos agrupados a un array
  return Object.values(productosAgrupados);
}




// Función para generar el formato de facturas (versión corregida)
document.getElementById("descargar-formato-facturas-btn").addEventListener("click", async () => {
  try {
    const pedidosVisibles = obtenerPedidosVisibles();
    const pedidosNoFacturados = pedidosVisibles.filter(pedido => !pedido.facturado);

    if (pedidosNoFacturados.length === 0) {
      Swal.fire("¡Atención!", "No hay pedidos no facturados para generar el formato de facturas.", "warning");
      return;
    }

    const response = await fetch("clientes_productos.xlsx");
    const arrayBuffer = await response.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });

    const hojasClientes = [
      "DON MAMINO", "SARCLETTI SANTA CATALINA", "SARCLETTI CHORRILLOS", "SARCLETTI OPEN",
      "AQP", "HOTEL BRITANIA COLINA", "HOTEL BRITANIA INDEPENDENCIA", "UNIVERSIDAD SAN MARTIN",
      "THE FOOD CHANNEL", "COCOA Y MIEL", "CANELA Y NUEZ", "JOSE ANTONIO SAN ISIDRO",
      "JOSE ANTONIO CHACARILLA", "HOTEL IBEROSTAR", "ANA VELLANA", "SANGUCHERIA BYB",
      "LA MAR PREFE", "DUZKA", "ANTOJERIA MIRAFLORES", "ANTOJERIA MAGDALENA", "MORELIA",
      "RINCONCITO DE TIABAYA", "RENZO COSTA", "NOVA"
    ];

    const workbookFormato = new ExcelJS.Workbook();
    const worksheetFormato = workbookFormato.addWorksheet("Formato Facturas");
    worksheetFormato.addRow(["N°", "Nombre de Empresa (G3)", "Datos de Factura (JSON)", "Nombre Original", "Productos No Agregados", "Tipo de Pedido"]);

    const hojaPrueba = workbook.Sheets["PRUEBA"];
    const productosPrueba = hojaPrueba ? XLSX.utils.sheet_to_json(hojaPrueba, { header: 1 }) : [];

    let nroFacturaGlobal = 1;
    const clientesNoEncontrados = [];

    // Objeto para agrupar pedidos por cliente
    const pedidosPorCliente = {};

    // Primero agrupamos todos los pedidos por cliente
    const pedidosOrdenados = [...pedidosNoFacturados].sort((a, b) => a.fecha - b.fecha);
    
    pedidosOrdenados.forEach(pedido => {
      const cliente = pedido.cliente;
      const tipoPedido = pedido.tipoPedido;
      
      if (!pedidosPorCliente[cliente]) {
        pedidosPorCliente[cliente] = [];
      }
      
      pedidosPorCliente[cliente].push({
        ...pedido,
        productos: [...pedido.productos] // Copia de los productos
      });
    });

    // Procesamos cada grupo de pedidos por cliente
    for (const cliente in pedidosPorCliente) {
      const pedidosDelCliente = pedidosPorCliente[cliente];
      const hojaCliente = hojasClientes.find(hoja => cliente.includes(hoja));
      
      if (!hojaCliente) {
        if (!clientesNoEncontrados.includes(cliente)) {
          clientesNoEncontrados.push(cliente);
        }
        continue;
      }

      const sheet = workbook.Sheets[hojaCliente];
      const clientesProductos = XLSX.utils.sheet_to_json(sheet, { header: 1 });

      if (!clientesProductos || clientesProductos.length < 3 || !clientesProductos[2][6]) {
        console.warn(`⚠️ La hoja ${hojaCliente} no tiene la estructura esperada.`);
        continue;
      }

      const nombreEmpresa = clientesProductos[2][6];
      const debeDividir = clientesProductos[2][9] === "DIVIDIR CADA 20 PRODUCTOS";

      // Array para almacenar los pedidos consolidados
      const pedidosConsolidados = [];
      
      // Procesamos los pedidos del cliente en orden cronológico
      for (let i = 0; i < pedidosDelCliente.length; i++) {
        const pedido = pedidosDelCliente[i];
        const tipoPedido = pedido.tipoPedido;

        if (tipoPedido === "Aumento De Pedido Anterior (Facturar junto al pedido anterior)") {
          // Buscamos el último pedido consolidado del mismo cliente
          const ultimoPedidoConsolidado = pedidosConsolidados[pedidosConsolidados.length - 1];
          
          if (ultimoPedidoConsolidado) {
            // Agregamos los productos al último pedido consolidado
            pedido.productos.forEach(producto => {
              const productoExistente = ultimoPedidoConsolidado.productos.find(p => p.nombre === producto.nombre);
              if (productoExistente) {
                productoExistente.cantidad += producto.cantidad;
              } else {
                ultimoPedidoConsolidado.productos.push({...producto});
              }
            });
            // Marcamos el tipo de pedido como consolidado
            ultimoPedidoConsolidado.tiposPedido = ultimoPedidoConsolidado.tiposPedido || [ultimoPedidoConsolidado.tipoPedido];
            ultimoPedidoConsolidado.tiposPedido.push(tipoPedido);
          } else {
            // Si no hay pedido anterior, lo tratamos como nuevo pedido (caso extremo)
            pedidosConsolidados.push({
              ...pedido,
              tiposPedido: [tipoPedido]
            });
          }
        } else {
          // Para "Nuevo Pedido", "Corrección de Pedido" o "Aumento De Pedido Anterior (Facturar Aparte)"
          // Creamos un nuevo pedido consolidado
          pedidosConsolidados.push({
            ...pedido,
            tiposPedido: [tipoPedido]
          });
        }
      }

      // Ahora generamos las facturas para los pedidos consolidados
      for (const pedidoConsolidado of pedidosConsolidados) {
        // Pre-cargar todos los PRUEBA1 a PRUEBA10 con UND, KG y ATD para ESTE PEDIDO
        const productosPruebaDisponibles = {};
        for (let i = 1; i <= 10; i++) {
          productosPruebaDisponibles[`PRUEBA${i}`] = {
            UND: productosPrueba.find(row => row[1] === `PRUEBA${i}` && row[2] === "UND"),
            KG: productosPrueba.find(row => row[1] === `PRUEBA${i}` && row[2] === "KG"),
            ATD: productosPrueba.find(row => row[1] === `PRUEBA${i}` && row[2] === "ATD")
          };
        }

        const productos = pedidoConsolidado.productos;
        const productosNoAgregados = [];
        const lotesProductos = debeDividir ? dividirEnLotes(productos, 20) : [productos];

        lotesProductos.forEach((lote) => {
          const productosFormateados = lote.map((producto) => {
            const nombreProducto = producto.nombre;
            const unidad = detectarUnidad(nombreProducto);
            
            // Buscar en lista principal del cliente
            const productoEncontrado = clientesProductos.find((row) => row[0] === nombreProducto);
            if (productoEncontrado) {
              return {
                nombre: productoEncontrado[1],
                cantidad: convertirCajasAKg(producto),
                unidad: productoEncontrado[2],
                precio: productoEncontrado[3]
              };
            }
            
            // Buscar en PRUEBA disponibles para ESTE PEDIDO
            for (let i = 1; i <= 10; i++) {
              const pruebaKey = `PRUEBA${i}`;
              if (productosPruebaDisponibles[pruebaKey]?.[unidad]) {
                const productoPrueba = productosPruebaDisponibles[pruebaKey][unidad];
                delete productosPruebaDisponibles[pruebaKey][unidad]; // Marcar como usado
                
                return {
                  nombre: productoPrueba[1],
                  cantidad: producto.cantidad,
                  unidad: productoPrueba[2],
                  precio: productoPrueba[3],
                  nombreOriginal: nombreProducto
                };
              }
            }
            
            // Si no se encuentra
            productosNoAgregados.push(nombreProducto);
            return null;
          }).filter(Boolean);

          const productosAgrupados = agruparProductos(productosFormateados);
          const datosFactura = { productos: productosAgrupados };

          // Mostramos el tipo de pedido original (el primero si hay varios)
          const tipoPedidoMostrar = pedidoConsolidado.tiposPedido[0];

          worksheetFormato.addRow([
            nroFacturaGlobal++,
            nombreEmpresa,
            JSON.stringify(datosFactura, null, 2),
            cliente,
            productosNoAgregados.join(", "),
            tipoPedidoMostrar
          ]);
        });
      }
    }

    // Ajustar columnas
    worksheetFormato.columns = [
      { width: 10 }, { width: 30 }, { width: 80 }, 
      { width: 30 }, { width: 30 }, { width: 30 }
    ];

    // Guardar archivo
    const buffer = await workbookFormato.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `formato_facturas_${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);

    Swal.fire("¡Éxito!", "El formato de facturas ha sido generado correctamente.", "success");

    if (clientesNoEncontrados.length > 0) {
      Swal.fire({
        title: "Clientes no encontrados",
        html: `Los siguientes clientes no están en la lista de facturas:<br><br>${clientesNoEncontrados.join("<br>")}`,
        icon: "warning",
      });
    }
  } catch (error) {
    console.error("Error generando el formato de facturas:", error);
    Swal.fire("¡Error!", "Hubo un problema al generar el formato de facturas.", "error");
  }
});




// Función para detectar la unidad de medida
function detectarUnidad(nombreProducto) {
  const nombre = nombreProducto.toLowerCase();
  
  // Primero verificar unidades específicas
  if (nombre.includes("uni") || nombre.includes("und") || nombre.includes("unidad") || nombre.includes("unidades")) {
    return "UND";
  } else if (nombre.includes("kg") || nombre.includes("kilo") || nombre.includes("kilogramo")) {
    return "KG";
  } else if (nombre.includes("atd") || nombre.includes("atado") || nombre.includes("atados")) {
    return "ATD";
  } else if (nombre.includes("caja") || nombre.includes("jaba")) {
    return "KG"; // Las cajas se convierten a KG
  }
  
  // Revisar formato "x atd" o similar
  const match = nombre.match(/(\sx\s|\s)(atd|atado|atados|kg|kilo|kilogramo|und|uni|unidad|unidades)\b/i);
  if (match) {
    const unidad = match[2].toUpperCase();
    if (unidad === 'ATADO' || unidad === 'ATADOS') return 'ATD';
    if (unidad === 'KILO' || unidad === 'KILOGRAMO') return 'KG';
    if (unidad === 'UNI' || unidad === 'UNIDAD' || unidad === 'UNIDADES') return 'UND';
    return unidad;
  }
  
  // Por defecto KG
  return "KG";
}




// Función para dividir un array en lotes de tamaño específico
function dividirEnLotes(array, tamanoLote) {
  const lotes = [];
  for (let i = 0; i < array.length; i += tamanoLote) {
    lotes.push(array.slice(i, i + tamanoLote));
  }
  return lotes;
}







//GENERAR EXCELS PARA DELIVERYS
// Función para generar el Excel de delivery con fórmulas y formato de moneda
async function generarExcelDelivery(pedido) {
  try {
    // Leer el archivo Excel de clientes y productos
    const response = await fetch("clientes_productos.xlsx");
    const arrayBuffer = await response.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });

    // Buscar la hoja "DELIVERY"
    const hojaDelivery = workbook.Sheets["DELIVERY"];
    if (!hojaDelivery) {
      Swal.fire("¡Error!", "No se encontró la hoja 'DELIVERY' en el archivo Excel.", "error");
      return;
    }

    // Convertir la hoja a JSON
    const productosDelivery = XLSX.utils.sheet_to_json(hojaDelivery, { header: 1 });

    // Buscar la hoja "DIRECCIONES" (si existe)
    const hojaDirecciones = workbook.Sheets["DIRECCIONES"];
    let direcciones = [];
    if (hojaDirecciones) {
      const direccionesData = XLSX.utils.sheet_to_json(hojaDirecciones, { header: 1 });
      direcciones = direccionesData.slice(1).map((row) => ({
        nombre: row[0], // nombre del cliente
        direccion: row[1], // dirección
        correo: row[2], // correo
        celular: row[3], // celular
      }));
    }

    // Crear un nuevo libro de Excel para el formato de delivery
    const workbookDelivery = new ExcelJS.Workbook();
    const worksheetDelivery = workbookDelivery.addWorksheet("Delivery");

    // Agregar el título de la empresa
    const tituloRow = worksheetDelivery.addRow(["CORPORACION PERUANA AGROFRESH"]);
    tituloRow.getCell(1).font = {
      name: "Rockwell Condensed", // Tipo de letra
      size: 26, // Tamaño de letra
      bold: true,
      color: { argb: "7030A0" }, // Color del texto
    };
    tituloRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    worksheetDelivery.mergeCells("A1:G1"); // Ajustar a 7 columnas ahora (A-G)

    // Encabezados del formato de delivery (ahora con 7 columnas)
    const encabezados = [
      "DESCRIPCION",
      "UNIDAD",
      "PRECIO",
      "CANTIDAD",
      "TOTAL A PAGAR",
      "PRODUCTO SELECCIONADO",
      "DESCRIPCIÓN ADICIONAL" // Nueva columna
    ];
    worksheetDelivery.addRow(encabezados);

    // Aplicar estilos a los encabezados
    const headerRow = worksheetDelivery.getRow(2);
    headerRow.eachCell((cell) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "4F81BD" }, // Fondo azul
      };
      cell.font = {
        bold: true,
        color: { argb: "FFFFFF" }, // Texto blanco
      };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = {
        top: { style: "thin" },
        bottom: { style: "thin" },
        left: { style: "thin" },
        right: { style: "thin" },
      };
    });

    // Variables para la sumatoria
    let sumatoriaTotal = 0;
    const productosFormateados = [];

    // Recorrer los productos del pedido y buscar en la hoja "DELIVERY"
    pedido.productos.forEach((producto, index) => {
      const nombreProducto = producto.nombre;
      const cantidad = producto.cantidad;
      const descripcionAdicional = producto.descripcion || ""; // Nueva variable para la descripción

      // Buscar el producto en la hoja "DELIVERY"
      const productoEncontrado = productosDelivery.find((row) => row[0] === nombreProducto);

      let descripcion, unidad, precio, totalAPagar;

      if (productoEncontrado) {
        descripcion = productoEncontrado[1];
        unidad = productoEncontrado[2];
        precio = productoEncontrado[3];
      } else {
        descripcion = nombreProducto;
        unidad = detectarUnidad(nombreProducto);
        precio = 1.0;
      }

      totalAPagar = precio * cantidad;
      sumatoriaTotal += totalAPagar;

      productosFormateados.push({
        descripcion,
        unidad,
        precio: `S/.${precio.toFixed(2)}`,
        cantidad,
        totalAPagar: `S/.${totalAPagar.toFixed(2)}`,
        productoSeleccionado: nombreProducto,
        descripcionAdicional // Agregar la descripción al objeto
      });

      // Agregar la fila al Excel con la nueva columna (7 columnas ahora)
      const row = worksheetDelivery.addRow([
        descripcion,
        unidad,
        precio,
        cantidad,
        { formula: `C${index + 3}*D${index + 3}` },
        nombreProducto,
        descripcionAdicional // Nueva columna con la descripción
      ]);

      // Aplicar formato de moneda "S/ Español (Perú)" a la columna "TOTAL A PAGAR"
      const totalAPagarCell = row.getCell(5);
      totalAPagarCell.numFmt = '"S/"#,##0.00';

      // Aplicar estilos a las filas (negrita y cursiva)
      row.eachCell((cell) => {
        cell.font = { bold: true, italic: true };
        cell.border = {
          top: { style: "thin" },
          bottom: { style: "thin" },
          left: { style: "thin" },
          right: { style: "thin" },
        };
        cell.alignment = { vertical: "middle", horizontal: "left" };
      });

      // Centrar el texto en la columna "CANTIDAD"
      const cantidadCell = row.getCell(4);
      cantidadCell.alignment = { vertical: "middle", horizontal: "center" };
    });

    // Resto del código permanece igual, pero ajustando las fusiones de celdas para 7 columnas
    // Verificar si el total es menor a 100 soles
    let filaDelivery = null;
    if (sumatoriaTotal < 100) {
      filaDelivery = worksheetDelivery.addRow([
        "DELIVERY",
        "",
        10.0,
        1,
        { formula: `C${productosFormateados.length + 3}*D${productosFormateados.length + 3}` },
        "DELIVERY",
        "" // Descripción adicional vacía para delivery
      ]);

      const deliveryTotalAPagarCell = filaDelivery.getCell(5);
      deliveryTotalAPagarCell.numFmt = '"S/"#,##0.00';

      filaDelivery.eachCell((cell) => {
        cell.fill = {
          type: "pattern",
          pattern: "solid",
          fgColor: { argb: "FFD966" },
        };
      });

      const cantidadCellDelivery = filaDelivery.getCell(4);
      cantidadCellDelivery.alignment = { vertical: "middle", horizontal: "center" };
    }

    // Calcular la última fila a incluir en la suma
    const ultimaFila = filaDelivery ? filaDelivery.number : productosFormateados.length + 2;

    // Agregar la fila de "TOTAL A PAGAR" (ajustada para 7 columnas)
    const totalRow = worksheetDelivery.addRow([
      "TOTAL A PAGAR",
      "",
      "",
      "",
      { formula: `SUM(E3:E${ultimaFila})` },
      "",
      "" // Descripción adicional vacía para el total
    ]);

    const totalAPagarFinalCell = totalRow.getCell(5);
    totalAPagarFinalCell.numFmt = '"S/"#,##0.00';

    totalRow.eachCell((cell, colNumber) => {
      cell.fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "D9E1F2" },
      };
      cell.font = { bold: true, size: 20 };

      if (colNumber === 1) {
        cell.alignment = { vertical: "middle", horizontal: "center" };
      }

      if (colNumber === 5) {
        cell.alignment = { vertical: "middle", horizontal: "left" };
      }
    });

    // Fusionar celdas para la fila de total (ajustado para 7 columnas)
    worksheetDelivery.mergeCells(`A${totalRow.number}:D${totalRow.number}`);
    worksheetDelivery.mergeCells(`E${totalRow.number}:G${totalRow.number}`);

    // Agregar una fila vacía después de "TOTAL A PAGAR"
    worksheetDelivery.addRow([]);

    // Agregar fila de "TOTAL PRODUCTOS" con fórmula CONTAR
    const totalProductosRow = worksheetDelivery.addRow([
      "TOTAL PRODUCTOS",
      { 
        formula: `COUNTIF(A3:A${productosFormateados.length + 2},"<>")`,
        type: 'formula' 
      }
    ]);

    // Aplicar estilos (igual que antes)
    totalProductosRow.height = 20;
    totalProductosRow.getCell(1).font = { size: 14, bold: true };
    totalProductosRow.getCell(2).font = { size: 14, bold: true };
    totalProductosRow.eachCell((cell) => {
      cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
      cell.alignment = { vertical: "middle", horizontal: "left" };
    });

    // Agregar una fila vacía antes de "DATOS DEL CLIENTE"
    worksheetDelivery.addRow([]);

    // Agregar "DATOS DEL CLIENTE" en tamaño de letra 20 y centrado
    const datosClienteRow = worksheetDelivery.addRow(["DATOS DEL CLIENTE"]);
    datosClienteRow.getCell(1).font = { size: 20, bold: true };
    datosClienteRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    worksheetDelivery.mergeCells(`A${datosClienteRow.number}:F${datosClienteRow.number}`); // Fusionar todas las columnas

    // Agregar el nombre del cliente
    const clienteRow = worksheetDelivery.addRow([`Cliente: ${pedido.cliente}`]); // Usar el nombre del cliente del pedido
    clienteRow.height = 30; // Altura de la fila
    clienteRow.eachCell((cell) => {
      cell.font = { size: 14, bold: true, italic: true }; // Tamaño 14, negrita y cursiva
      cell.border = {
        top: { style: "thin" },
        bottom: { style: "thin" },
        left: { style: "thin" },
        right: { style: "thin" },
      };
      cell.alignment = { horizontal: "left" };
    });
    worksheetDelivery.mergeCells(`A${clienteRow.number}:F${clienteRow.number}`); // Fusionar todas las columnas

    // Buscar la dirección, correo y celular del cliente (si existe)
    const clienteEncontrado = direcciones.find((cliente) =>
      pedido.cliente.toLowerCase().includes(cliente.nombre.toLowerCase())
    );

    if (clienteEncontrado) {
      // Agregar dirección (si tiene contenido)
      if (clienteEncontrado.direccion) {
        const direccionRow = worksheetDelivery.addRow([`Dirección: ${clienteEncontrado.direccion}`]);
        direccionRow.height = 30; // Altura de la fila
        direccionRow.eachCell((cell) => {
          cell.font = { size: 14, bold: true, italic: true }; // Tamaño 14, negrita y cursiva
          cell.border = {
            top: { style: "thin" },
            bottom: { style: "thin" },
            left: { style: "thin" },
            right: { style: "thin" },
          };
          cell.alignment = { horizontal: "left" };
        });
        worksheetDelivery.mergeCells(`A${direccionRow.number}:F${direccionRow.number}`); // Fusionar todas las columnas
      }

      // Agregar celular (si tiene contenido)
      if (clienteEncontrado.celular) {
        const celularRow = worksheetDelivery.addRow([`Celular: ${clienteEncontrado.celular}`]);
        celularRow.height = 30; // Altura de la fila
        celularRow.eachCell((cell) => {
          cell.font = { size: 14, bold: true, italic: true }; // Tamaño 14, negrita y cursiva
          cell.border = {
            top: { style: "thin" },
            bottom: { style: "thin" },
            left: { style: "thin" },
            right: { style: "thin" },
          };
          cell.alignment = { horizontal: "left" };
        });
        worksheetDelivery.mergeCells(`A${celularRow.number}:F${celularRow.number}`); // Fusionar todas las columnas
      }
    }

    // Agregar "NÚMERO DE CUENTA PARA DEPOSITOS" en tamaño de letra 16 y centrado
    const cuentasRow = worksheetDelivery.addRow(["NÚMERO DE CUENTA PARA DEPOSITOS"]);
    cuentasRow.getCell(1).font = { size: 16, bold: true };
    cuentasRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    worksheetDelivery.mergeCells(`A${cuentasRow.number}:F${cuentasRow.number}`); // Fusionar todas las columnas

    // Agregar las cuentas bancarias
    const cuentas = [
      "BCP:  CTA CTE: 194-2204895-0-65 / CCI: 002-194-002204895065-97",
      "SCOTIABANK: CTA CTE: 000-9582584 / CCI: 009-204-000009582584-90",
      "BBVA CONTINENTAL: CTA CTE 0011-0149-0100027969 / CCI: 0011-0149-000100027969-23",
    ];

    cuentas.forEach((cuenta) => {
      const cuentaRow = worksheetDelivery.addRow([cuenta]);
      cuentaRow.eachCell((cell) => {
        cell.font = { size: 12, bold: true, italic: true }; // Tamaño 12, negrita y cursiva
        cell.border = {
          top: { style: "thin" },
          bottom: { style: "thin" },
          left: { style: "thin" },
          right: { style: "thin" },
        };
        cell.alignment = { vertical: "middle", horizontal: "center" }; // Centrado
      });
      worksheetDelivery.mergeCells(`A${cuentaRow.number}:F${cuentaRow.number}`); // Fusionar todas las columnas
    });

    // Ajustar el ancho de las columnas (ahora 7 columnas)
    worksheetDelivery.columns = [
      { width: 30 }, // DESCRIPCION
      { width: 15 }, // UNIDAD
      { width: 15 }, // PRECIO
      { width: 15 }, // CANTIDAD
      { width: 15 }, // TOTAL A PAGAR
      { width: 30 }, // PRODUCTO SELECCIONADO
      { width: 30 }  // DESCRIPCIÓN ADICIONAL (nueva columna)
    ];

    // Guardar el archivo Excel
    const buffer = await workbookDelivery.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = `delivery_${pedido.cliente}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);

    // Mostrar mensaje de éxito
    Swal.fire("¡Éxito!", "El archivo de delivery ha sido generado correctamente.", "success");
  } catch (error) {
    console.error("Error generando el archivo de delivery:", error);
    Swal.fire("¡Error!", "Hubo un problema al generar el archivo de delivery.", "error");
  }
}


// AÑADE ESTE CÓDIGO A TUS ARCHIVOS JS DE LOS PANELES

document.getElementById("back-to-menu-btn").addEventListener("click", () => {
  window.location.href = "seleccion.html";
});



// PEGA TODO ESTE BLOQUE AL FINAL DE TU ARCHIVO admin.js

// --- LÓGICA DEL MODAL DE SELECCIÓN DE PROYECTADO ---

const proyectadoModal = document.getElementById("proyectado-selection-modal");
const closeProyectadoModalBtn = document.getElementById("close-proyectado-modal");
const proyectadoPedidosList = document.getElementById("proyectado-pedidos-list");
const proyectadoSelectAll = document.getElementById("proyectado-select-all");
const generarProyectadoBtn = document.getElementById("generar-proyectado-btn");

function abrirModalProyectado(pedidos) {
  proyectadoPedidosList.innerHTML = "";
  
  pedidos.forEach(pedido => {
    const itemDiv = document.createElement("div");
    itemDiv.className = "proyectado-pedido-item";
    
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = `proyectado-pedido-${pedido.id}`;
    checkbox.dataset.pedido = JSON.stringify(pedido);
    checkbox.checked = true;
    
    const label = document.createElement("label");
    label.htmlFor = `proyectado-pedido-${pedido.id}`;
    const fechaLegible = pedido.fecha ? new Date(pedido.fecha).toLocaleString('es-PE') : 'Sin fecha';
    label.textContent = `${pedido.cliente} - ${fechaLegible}`;
    
    itemDiv.appendChild(checkbox);
    itemDiv.appendChild(label);
    proyectadoPedidosList.appendChild(itemDiv);
  });
  
  proyectadoSelectAll.checked = true;
  proyectadoModal.style.display = "flex";
}

proyectadoSelectAll.addEventListener("click", () => {
  const checkboxes = proyectadoPedidosList.querySelectorAll('input[type="checkbox"]');
  checkboxes.forEach(checkbox => checkbox.checked = proyectadoSelectAll.checked);
});

generarProyectadoBtn.addEventListener("click", () => {
  const pedidosSeleccionados = [];
  const checkboxes = proyectadoPedidosList.querySelectorAll('input[type="checkbox"]:checked');
  
  checkboxes.forEach(checkbox => {
    pedidosSeleccionados.push(JSON.parse(checkbox.dataset.pedido));
  });

  if (pedidosSeleccionados.length === 0) {
    alert("No has seleccionado ningún pedido para el proyectado.");
    return;
  }
  
  exportarProyectadoExcelOriginal(pedidosSeleccionados); // Llamamos a la nueva función
  proyectadoModal.style.display = "none";
});

closeProyectadoModalBtn.addEventListener("click", () => {
  proyectadoModal.style.display = "none";
});


// Función de exportación adaptada para los pedidos originales
async function exportarProyectadoExcelOriginal(pedidosParaExportar) {
  const productos = new Set();
  const pedidosIndividuales = [];

  const pedidosOrdenados = [...pedidosParaExportar].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

  pedidosOrdenados.forEach((pedido) => {
    const cliente = pedido.cliente;
    const tipoPedido = pedido.tipoPedido;
    const fechaPedido = new Date(pedido.fecha);

    // CAMBIO CLAVE: Aquí simplemente usamos la lista de productos tal cual,
    // ya que no hay que filtrar ni cambiar el nombre del campo 'cantidad'.
    const productosParaProyectado = pedido.productos;
    if (productosParaProyectado.length === 0) return;

    if (tipoPedido === "Nuevo Pedido" || tipoPedido.startsWith("Corrección") || tipoPedido.endsWith("(Facturar Aparte)")) {
      pedidosIndividuales.push({ cliente, productos: [...productosParaProyectado], fecha: fechaPedido });
    } else if (tipoPedido.includes("Aumento De Pedido Anterior")) {
      const pedidoAnterior = pedidosIndividuales.filter(p => p.cliente === cliente).sort((a, b) => b.fecha - a.fecha)[0];
      if (pedidoAnterior) {
        productosParaProyectado.forEach(producto => {
          const pExistente = pedidoAnterior.productos.find(p => p.nombre === producto.nombre);
          if (pExistente) pExistente.cantidad += producto.cantidad;
          else pedidoAnterior.productos.push({ ...producto });
        });
      } else {
        pedidosIndividuales.push({ cliente, productos: [...productosParaProyectado], fecha: fechaPedido });
      }
    }

    productosParaProyectado.forEach(p => productos.add(p.nombre));
  });

  // A partir de aquí, el resto del código es IDÉNTICO a la otra función,
  // porque ya hemos preparado los datos de la misma forma.
  const productosArray = Array.from(productos).sort((a, b) => a.localeCompare(b));
  pedidosIndividuales.sort((a, b) => a.fecha - b.fecha);

  const clientesConNumeros = {};
  pedidosIndividuales.forEach((pedido) => {
    clientesConNumeros[pedido.cliente] = (clientesConNumeros[pedido.cliente] || 0) + 1;
    pedido.numero = clientesConNumeros[pedido.cliente];
  });

  const tabla = [];
  const encabezados = ["Producto"];
  pedidosIndividuales.forEach((pedido) => {
    encabezados.push(`${pedido.cliente} (${pedido.numero})`);
  });
  encabezados.push("Total por Producto");
  tabla.push(encabezados);

  productosArray.forEach((productoNombre, i) => {
    let productoRow = [productoNombre];
    pedidosIndividuales.forEach((pedido) => {
      const productoEnPedido = pedido.productos.find(p => p.nombre === productoNombre);
      productoRow.push(productoEnPedido ? productoEnPedido.cantidad : "");
    });
    let ultimaColCliente = getExcelColumnLetter(pedidosIndividuales.length);
    let rowIndex = i + 2;
    productoRow.push({ formula: `SUM(B${rowIndex}:${ultimaColCliente}${rowIndex})` });
    tabla.push(productoRow);
  });
  
  const totalesClientes = ["Total por Cliente"];
  pedidosIndividuales.forEach((_, colIndex) => {
    const colLetter = getExcelColumnLetter(colIndex + 1);
    totalesClientes.push({ formula: `COUNT(${colLetter}2:${colLetter}${productosArray.length + 1})` });
  });
  
  const totalColLetter = getExcelColumnLetter(pedidosIndividuales.length + 1);
  const lastDataRow = productosArray.length + 1;
  totalesClientes.push({
    formula: `SUMPRODUCT(--(ISNUMBER(${totalColLetter}2:${totalColLetter}${lastDataRow})))`
  });
  tabla.push(totalesClientes);

  const workbook = new ExcelJS.Workbook();
  const worksheet = workbook.addWorksheet("Proyeccion de Productos");
  
  const headerStyle = { font: { bold: true, color: { argb: "FFFFFF" } }, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "4F81BD" } }, border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }, alignment: { vertical: "top", horizontal: "left", wrapText: true, textRotation: 45 } };
  const cellStyle = { border: { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } }, alignment: { vertical: "middle", horizontal: "center" } };
  const lastColumnStyle = { ...cellStyle, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "FFD966" } }, font: { bold: true } };
  const lastRowStyle = { ...cellStyle, fill: { type: "pattern", pattern: "solid", fgColor: { argb: "D9E1F2" } }, font: { bold: true } };

  worksheet.addRow(encabezados);
  worksheet.getRow(1).height = 70;
  worksheet.getRow(1).eachCell((cell) => { cell.style = headerStyle; });

  tabla.slice(1).forEach(fila => worksheet.addRow(fila));

  worksheet.eachRow({ includeEmpty: true }, (row, rowNumber) => {
    if (rowNumber > 1) {
      row.eachCell((cell, colNumber) => {
        if (colNumber === encabezados.length) cell.style = lastColumnStyle;
        else if (rowNumber === tabla.length) cell.style = lastRowStyle;
        else cell.style = cellStyle;
      });
    }
  });

  worksheet.columns = [{ width: 30 }, ...pedidosIndividuales.map(() => ({ width: 20 })), { width: 20 }];
  
  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "proyeccion_productos_originales.xlsx";
  a.click();
  URL.revokeObjectURL(url);

  alert("El archivo Excel del proyectado se generó correctamente.");
}



// Añade esto a admin.js
document.getElementById("ir-papelera-btn").addEventListener("click", () => {
  window.location.href = "papelera-originales.html";
});