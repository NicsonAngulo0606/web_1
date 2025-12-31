import { db, auth, signOut } from './firebase-config.js';
import { collection, getDocs, deleteDoc, doc, updateDoc, getDoc, query, where } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import ExcelJS from "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/+esm";

// Variable global para almacenar los datos de los pedidos actualmente visibles
let pedidosVisiblesData = [];


// Obtén las referencias al modal al inicio de tu archivo JS
const pdfModal = document.getElementById("pdf-options-modal");
const closePdfModalBtn = document.getElementById("close-pdf-modal");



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



function generarPDF(pedido, tipoCantidad, titulo) {
  const { jsPDF } = window.jspdf;
  const doc = new jsPDF();
  const margin = 10;
  const pageWidth = doc.internal.pageSize.getWidth();
  const columnWidth = (pageWidth - 2 * margin) / 2;
  const lineHeight = 10;
  let y = margin;

  const splitText = (text, maxWidth) => {
    const words = text.split(' ');
    let lines = [];
    let currentLine = words[0] || '';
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

  doc.setFontSize(18);
  doc.text(`Detalles del Pedido (${titulo})`, margin, y);
  y += lineHeight * 2;

  doc.setFontSize(12);
  doc.text(`Cliente: ${pedido.cliente}`, margin, y);
  y += lineHeight;
  doc.text(`Tipo de Pedido: ${pedido.tipoPedido}`, margin, y);
  y += lineHeight;

  const fechaHora = pedido.fecha ? pedido.fecha.toLocaleString("es-PE", { timeZone: "America/Lima", hour12: true }) : "N/A";
  doc.text(`Fecha y Hora: ${fechaHora}`, margin, y);
  y += lineHeight * 2;

  let column = 0, x = margin;

  pedido.productos.forEach((producto) => {
    // Obtenemos la cantidad principal según la opción elegida
    const cantidadPrincipal = producto[tipoCantidad] || 0;
    
    if (cantidadPrincipal > 0) {
      const nombre = producto.nombre;
      const descripcion = producto.descripcion;
      let textoProducto = "";

      // --- ¡AQUÍ ESTÁ LA NUEVA LÓGICA INTELIGENTE! ---
      // Verificamos si estamos generando el PDF de "Cantidades Originales"
      if (tipoCantidad === 'cantidadOriginal') {
        const cantidadOriginal = producto.cantidadOriginal;
        const pesajeReal = producto.pesajeReal;

        // Construimos el texto base
        let textoBase = `${cantidadOriginal} - ${nombre}`;
        if (descripcion) textoBase += ` (${descripcion})`;

        // Añadimos el Pesaje Real SÓLO si es diferente al original
        if (cantidadOriginal !== pesajeReal) {
          textoProducto = `${textoBase} <PR: ${pesajeReal}>`; // Usando corchetes angulares
        } else {
          textoProducto = textoBase; // Si son iguales, no se añade nada
        }
      } else {
        // Para los otros PDFs (Proyectado, Pesaje Real), el comportamiento es el de siempre
        textoProducto = descripcion ? `${cantidadPrincipal} - ${nombre} (${descripcion})` : `${cantidadPrincipal} - ${nombre}`;
      }
      
      const lines = splitText(textoProducto, columnWidth - 5);
      
      const spaceNeeded = lines.length * lineHeight;
      const spaceAvailable = doc.internal.pageSize.getHeight() - y - margin;
      if (spaceNeeded > spaceAvailable) {
        if (column === 0) {
          column = 1; x = margin + columnWidth; y = margin + lineHeight * 4;
        } else {
          doc.addPage(); column = 0; x = margin; y = margin;
        }
      }
      lines.forEach((line) => { doc.text(line, x, y); y += lineHeight; });
    }
  });

  doc.save(`pedido_${pedido.cliente}_${titulo.replace(/\s/g, '_')}.pdf`);
}


// Actualizar contadores (sin cambios)
function actualizarContadores() {
  const pedidos = document.querySelectorAll(".facturado-checkbox");
  document.getElementById("total-pedidos").textContent = pedidos.length;
  document.getElementById("pedidos-facturados").textContent = Array.from(pedidos).filter(cb => cb.checked).length;
  document.getElementById("pedidos-no-facturados").textContent = Array.from(pedidos).filter(cb => !cb.checked).length;
}



async function cargarPedidos(filtroNombre = "", fechaInicio = null, fechaFin = null, filtroTipoPedido = "") {
  try {
    let pedidosRef = collection(db, "PLACEHOLDER");
    let filtros = [where("status", "==", "activo")];
    let consulta;
    if (fechaInicio) filtros.push(where("fecha", ">=", fechaInicio));
    if (fechaFin) filtros.push(where("fecha", "<=", fechaFin));
    if (filtroTipoPedido) filtros.push(where("tipoPedido", "==", filtroTipoPedido));
    if (filtros.length > 1) {
      consulta = query(pedidosRef, ...filtros);
    } else {
      const hoy = new Date();
      const hoyInicio = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate());
      const hoyFin = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + 1);
      // CAMBIO 2: Añadimos el filtro de status a la consulta por defecto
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
    tbody.innerHTML = "";
    if (cardsContainer) cardsContainer.innerHTML = "";
    
    const pedidosArray = [];
    querySnapshot.forEach((doc) => {
      const pedido = doc.data();
      pedido.id = doc.id;
      pedido.fecha = pedido.fecha?.toDate();
      if (!filtroNombre || (pedido.cliente && pedido.cliente.toLowerCase().includes(filtroNombre.toLowerCase()))) {
        pedidosArray.push(pedido);
      }
    });

    pedidosArray.sort((a, b) => (a.fecha || 0) - (b.fecha || 0));
    pedidosVisiblesData = [...pedidosArray];

    const isMobile = window.innerWidth <= 768;
    const container = isMobile ? cardsContainer : tbody;

    pedidosArray.forEach((pedido) => {
      const productosHtml = pedido.productos.map((p) => `<li>${p.nombre} - ${p.cantidadOriginal}</li>`).join("");
      const fechaFormateada = pedido.fecha ? pedido.fecha.toLocaleString("es-PE", { hour12: true }) : 'N/A';
      const esDelivery = pedido.cliente.includes("DELIVERY");
      
      const estado = pedido.estado || 'Pendiente';
      const claseEstado = estado === 'Modificado' ? 'estado-modificado' : 'estado-pendiente';
      const estadoHtml = `<span class="estado-pedido ${claseEstado}">${estado}</span>`;
      
      let html;
      if (isMobile) {
        // La vista móvil ya es correcta, la mantenemos.
        html = `
          <div class="pedido-card">
            <div class="header">
              <span>${pedido.cliente}</span>
              ${estadoHtml}
            </div>
            <div class="details">
              <p><strong>Fecha:</strong> ${fechaFormateada}</p>
              <p><strong>Tipo:</strong> ${pedido.tipoPedido}</p>
              <ul>${productosHtml}</ul>
              <div class="acciones">
                <label><input type="checkbox" class="facturado-checkbox" data-id="${pedido.id}" ${pedido.facturado ? "checked" : ""}> Facturado</label>
                <button class="editar-btn" data-id="${pedido.id}">Editar</button>
                <button class="eliminar-btn" data-id="${pedido.id}">Eliminar</button>
                <button class="descargar-pdf-btn" data-id="${pedido.id}">
                  ${esDelivery ? "Descargar Excel" : "Descargar PDF"}
                </button>
              </div>
            </div>
          </div>`;
      } else {
        // CAMBIO CLAVE: Combinamos fecha y estado en la segunda celda (td).
        html = `
          <tr>
            <td>${pedido.cliente}</td>
            <td>${fechaFormateada}<br>${estadoHtml}</td> <!-- FECHA Y ESTADO JUNTOS -->
            <td>${pedido.tipoPedido}</td>
            <td>
              <button class="toggle-productos-btn" data-id="${pedido.id}">Mostrar</button>
              <ul class="productos-list" data-id="${pedido.id}">${productosHtml}</ul>
            </td>
            <td><input type="checkbox" class="facturado-checkbox" data-id="${pedido.id}" ${pedido.facturado ? "checked" : ""}></td>
            <td>
              <button class="editar-btn" data-id="${pedido.id}">Editar</button>
              <button class="eliminar-btn" data-id="${pedido.id}">Eliminar</button>
              <button class="descargar-pdf-btn" data-id="${pedido.id}">
                ${esDelivery ? "Descargar Excel" : "Descargar PDF"}
              </button>
            </td>
          </tr>`;
      }
      container.innerHTML += html;
    });

    actualizarContadores();
    agregarEventListeners();

  } catch (error) {
    console.error("Error al cargar pedidos de ejecución:", error);
  }
}

// Función para agregar todos los event listeners a los botones y checkboxes
function agregarEventListeners() {
    // Editar
    document.querySelectorAll(".editar-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-id");
            // CAMBIO CLAVE: Apuntamos a la nueva página de edición
            window.location.href = `edit-ejecucion.html?id=${id}`;
        });
    });

    // Eliminar
    // Eliminar (ahora es Archivar)
    document.querySelectorAll(".eliminar-btn").forEach(btn => {
        btn.addEventListener("click", async (event) => {
            event.stopPropagation();
            const id = btn.getAttribute("data-id");
            
            const result = await Swal.fire({
              title: '¿Archivar este pedido?',
              text: "El pedido se moverá a la papelera de ejecución.",
              icon: 'warning',
              showCancelButton: true,
              confirmButtonColor: '#d33',
              cancelButtonColor: '#3085d6',
              confirmButtonText: 'Sí, archivar',
              cancelButtonText: 'Cancelar'
            });

            if (result.isConfirmed) {
                try {
                    // CAMBIO CLAVE: Actualizamos el status en la colección correcta
                    await updateDoc(doc(db, "PLACEHOLDER", id), {
                        status: 'archivado'
                    });
                    Swal.fire('Archivado!', 'El pedido ha sido enviado a la papelera.', 'success');
                    cargarPedidos();
                } catch (error) {
                    console.error("Error al archivar:", error);
                    Swal.fire('Error', 'No se pudo archivar el pedido.', 'error');
                }
            }
        });
    });

    // Checkbox Facturado
    document.querySelectorAll(".facturado-checkbox").forEach(checkbox => {
        checkbox.addEventListener("change", async () => {
            const id = checkbox.getAttribute("data-id");
            await updateDoc(doc(db, "PLACEHOLDER", id), { facturado: checkbox.checked });
            actualizarContadores();
        });
    });

    // Mostrar/Ocultar Productos
    document.querySelectorAll(".toggle-productos-btn").forEach(btn => {
        btn.addEventListener("click", () => {
            const id = btn.getAttribute("data-id");
            const list = document.querySelector(`.productos-list[data-id="${id}"]`);
            list.classList.toggle("visible");
            btn.textContent = list.classList.contains("visible") ? "Ocultar" : "Mostrar";
        });
    });
    
    // Expandir tarjeta en móvil
    document.querySelectorAll(".pedido-card .header").forEach(header => {
        header.addEventListener("click", () => {
            header.parentElement.classList.toggle("expanded");
        });
    });

    // Ocultar botones si el cargo es 'trabajador'
    const cargo = localStorage.getItem('cargo');
    if (cargo === 'trabajador') {
        document.querySelectorAll('.eliminar-btn, .editar-btn').forEach(btn => btn.style.display = 'none');
    }

    // Listener modificado para abrir el modal
    // (Este es el código correcto que debe estar dentro de la función agregarEventListeners())

    // Listener que abre el modal CORRECTO (PDF o Excel)
    document.querySelectorAll(".descargar-pdf-btn").forEach(btn => {
        btn.addEventListener("click", async (event) => {
            event.stopPropagation();
            const id = btn.getAttribute("data-id");
            
            // Obtenemos el pedido para verificar si es DELIVERY
            const docRef = doc(db, "PLACEHOLDER", id);
            const docSnap = await getDoc(docRef);

            if (docSnap.exists()) {
                const pedido = docSnap.data();
                if (pedido.cliente.includes("DELIVERY")) {
                    // --> AHORA ABRE EL MODAL DE EXCEL
                    excelModal.dataset.pedidoId = id;
                    excelModal.style.display = 'flex';
                } else {
                    // --> ABRE EL MODAL DE PDF (esto ya funciona bien)
                    pdfModal.dataset.pedidoId = id;
                    pdfModal.style.display = 'flex';
                }
            } else {
                alert("Error: No se encontró el pedido.");
            }
        });
    });
}




async function generarExcelDelivery(pedido, tipoCantidad) {
  try {
    // --- LECTURA DE DATOS (SIN CAMBIOS) ---
    const response = await fetch("clientes_productos.xlsx");
    const arrayBuffer = await response.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });

    const hojaDelivery = workbook.Sheets["DELIVERY"];
    if (!hojaDelivery) {
      alert("¡Error! No se encontró la hoja 'DELIVERY' en el archivo Excel.");
      return;
    }
    const productosDelivery = XLSX.utils.sheet_to_json(hojaDelivery, { header: 1 });

    const hojaDirecciones = workbook.Sheets["DIRECCIONES"];
    let direcciones = [];
    if (hojaDirecciones) {
      const direccionesData = XLSX.utils.sheet_to_json(hojaDirecciones, { header: 1 });
      direcciones = direccionesData.slice(1).map((row) => ({
        nombre: row[0], direccion: row[1], correo: row[2], celular: row[3]
      }));
    }

    // --- CREACIÓN Y ESTILO DEL EXCEL (SIN CAMBIOS) ---
    const workbookDelivery = new ExcelJS.Workbook();
    const worksheetDelivery = workbookDelivery.addWorksheet("Delivery");

    const tituloRow = worksheetDelivery.addRow(["CORPORACION PERUANA AGROFRESH"]);
    tituloRow.getCell(1).font = { name: "Rockwell Condensed", size: 26, bold: true, color: { argb: "7030A0" } };
    tituloRow.getCell(1).alignment = { vertical: "middle", horizontal: "center" };
    worksheetDelivery.mergeCells("A1:G1");

    const encabezados = ["DESCRIPCION", "UNIDAD", "PRECIO", "CANTIDAD", "TOTAL A PAGAR", "PRODUCTO SELECCIONADO", "DESCRIPCIÓN ADICIONAL"];
    const headerRow = worksheetDelivery.addRow(encabezados);
    headerRow.eachCell((cell) => {
      cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "4F81BD" } };
      cell.font = { bold: true, color: { argb: "FFFFFF" } };
      cell.alignment = { vertical: "middle", horizontal: "center" };
      cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
    });

    let sumatoriaTotal = 0;
    const productosParaFilaDelivery = [];

    // --- BUCLE DE PRODUCTOS (CON MODIFICACIÓN CLAVE) ---
    pedido.productos.forEach((producto) => {
      // CAMBIO CLAVE 1: La cantidad se obtiene dinámicamente del campo especificado.
      const cantidad = producto[tipoCantidad] || 0;

      // Si la cantidad para este tipo es 0 o menos, saltamos este producto.
      if (cantidad <= 0) {
        return; // 'continue' para el forEach
      }

      const nombreProducto = producto.nombre;
      const descripcionAdicional = producto.descripcion || "";
      const productoEncontrado = productosDelivery.find((row) => row[0] === nombreProducto);

      let descripcion, unidad, precio;
      if (productoEncontrado) {
        descripcion = productoEncontrado[1];
        unidad = productoEncontrado[2];
        precio = productoEncontrado[3];
      } else {
        descripcion = nombreProducto;
        unidad = detectarUnidad(nombreProducto);
        precio = 1.0;
      }

      sumatoriaTotal += precio * cantidad;
      productosParaFilaDelivery.push(producto); // Lo añadimos para el contador de filas

      const rowIndex = worksheetDelivery.rowCount + 1;
      const row = worksheetDelivery.addRow([
        descripcion,
        unidad,
        precio,
        cantidad, // <-- Usamos la cantidad dinámica correcta
        { formula: `C${rowIndex}*D${rowIndex}` },
        nombreProducto,
        descripcionAdicional
      ]);
      
      // Estilos de la fila (sin cambios)
      row.getCell(5).numFmt = '"S/"#,##0.00';
      row.eachCell((cell) => {
        cell.font = { bold: true, italic: true };
        cell.border = { top: { style: "thin" }, bottom: { style: "thin" }, left: { style: "thin" }, right: { style: "thin" } };
        cell.alignment = { vertical: "middle", horizontal: "left" };
      });
      row.getCell(4).alignment = { vertical: "middle", horizontal: "center" };
    });

    // --- CÁLCULO DE TOTALES Y DATOS DEL CLIENTE (SIN CAMBIOS EN LA LÓGICA) ---
    let filaDelivery = null;
    if (sumatoriaTotal > 0 && sumatoriaTotal < 100) {
      const rowIndex = worksheetDelivery.rowCount + 1;
      filaDelivery = worksheetDelivery.addRow(["DELIVERY", "", 10.0, 1, { formula: `C${rowIndex}*D${rowIndex}` }, "DELIVERY", ""]);
      filaDelivery.getCell(5).numFmt = '"S/"#,##0.00';
      filaDelivery.eachCell((cell) => { cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FFD966" } }; });
      filaDelivery.getCell(4).alignment = { vertical: "middle", horizontal: "center" };
    }

    const ultimaFila = worksheetDelivery.rowCount;
    if (ultimaFila > 2) { // Solo agregar total si hay productos
        const totalRow = worksheetDelivery.addRow(["TOTAL A PAGAR", "", "", "", { formula: `SUM(E3:E${ultimaFila})` }, "", ""]);
        totalRow.getCell(5).numFmt = '"S/"#,##0.00';
        totalRow.eachCell((cell, colNumber) => {
            cell.fill = { type: "pattern", pattern: "solid", fgColor: { argb: "D9E1F2" } };
            cell.font = { bold: true, size: 20 };
            if (colNumber === 1 || colNumber === 5) cell.alignment = { vertical: "middle", horizontal: "center" };
        });
        worksheetDelivery.mergeCells(`A${totalRow.number}:D${totalRow.number}`);
        worksheetDelivery.mergeCells(`E${totalRow.number}:G${totalRow.number}`);
    }

    worksheetDelivery.addRow([]);
    const totalProductosRow = worksheetDelivery.addRow(["TOTAL PRODUCTOS", { formula: `COUNT(D3:D${ultimaFila})` }]);
    // ... (El resto del código para estilizar y agregar datos del cliente, cuentas bancarias, etc., se mantiene igual que en tu original)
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

    // --- AJUSTE DE COLUMNAS Y GUARDADO (CON NOMBRE DINÁMICO) ---
    worksheetDelivery.columns = [
      { width: 30 }, { width: 15 }, { width: 15 }, { width: 15 },
      { width: 15 }, { width: 30 }, { width: 30 }
    ];

    const buffer = await workbookDelivery.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    // CAMBIO CLAVE 2: Nombre de archivo dinámico
    a.download = `delivery_${pedido.cliente}_${tipoCantidad}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);
    
    // Usamos alert simple para no interferir con el modal
    alert("El archivo de delivery ha sido generado correctamente.");

  } catch (error) {
    console.error("Error generando el archivo de delivery:", error);
    alert("Hubo un problema al generar el archivo de delivery.");
  }
}








// --- LÓGICA DE EXPORTACIÓN MODIFICADA ---

document.getElementById("exportar-excel-btn").addEventListener("click", () => {
  const pedidosVisibles = pedidosVisiblesData; // Usamos los datos globales ya filtrados
  if (pedidosVisibles.length === 0) {
    alert("No hay pedidos visibles para seleccionar.");
    return;
  }
  
  // Llamamos a la función que abre y prepara el modal de selección
  abrirModalProyectado(pedidosVisibles);
});




// Función para convertir cajas/jabas a kg
function convertirCajasAKg(producto) {
  const nombreProducto = producto.nombre.toLowerCase();
  const cantidad = producto.cantidad; // Esta función leerá la 'cantidad' que le pasemos
  if (nombreProducto.includes("caja") || nombreProducto.includes("jaba")) {
    return cantidad * 20;
  }
  return cantidad;
}

// Función para agrupar y sumar productos con el mismo nombre y unidad
function agruparProductos(productos) {
  const productosAgrupados = {};
  productos.forEach((producto) => {
    const clave = `${producto.nombre}-${producto.unidad}`;
    if (productosAgrupados[clave]) {
      productosAgrupados[clave].cantidad += producto.cantidad;
    } else {
      productosAgrupados[clave] = { ...producto };
    }
  });
  return Object.values(productosAgrupados);
}

// Función para dividir un array en lotes de tamaño específico
function dividirEnLotes(array, tamanoLote) {
  const lotes = [];
  for (let i = 0; i < array.length; i += tamanoLote) {
    lotes.push(array.slice(i, i + tamanoLote));
  }
  return lotes;
}











document.getElementById("descargar-formato-facturas-btn").addEventListener("click", async () => {
  try {
    const pedidosVisibles = pedidosVisiblesData; // Usamos los datos ya cargados
    const pedidosNoFacturados = pedidosVisibles.filter(pedido => !pedido.facturado);

    if (pedidosNoFacturados.length === 0) {
      alert("No hay pedidos no facturados para generar el formato de facturas.");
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
    const pedidosPorCliente = {};
    const pedidosOrdenados = [...pedidosNoFacturados].sort((a, b) => a.fecha - b.fecha);
    
    // Bucle de pre-procesamiento para usar 'pesajeReal'
    pedidosOrdenados.forEach(pedido => {
      const cliente = pedido.cliente;
      if (!pedidosPorCliente[cliente]) {
        pedidosPorCliente[cliente] = [];
      }
      
      // CAMBIO CLAVE: Almacenamos el pedido, pero transformamos la lista de productos
      pedidosPorCliente[cliente].push({
        ...pedido, // Mantenemos datos como fecha, tipo, etc.
        // Mapeamos los productos para que el campo 'cantidad' contenga el 'pesajeReal'
        productos: pedido.productos.map(p => ({
          nombre: p.nombre,
          cantidad: p.pesajeReal, // <-- ¡AQUÍ ESTÁ EL CAMBIO PRINCIPAL!
          descripcion: p.descripcion
        })).filter(p => p.cantidad > 0) // Solo facturamos si hay un pesaje real > 0
      });
    });

    // --- A PARTIR DE AQUÍ, EL RESTO DEL CÓDIGO FUNCIONA IGUAL PORQUE YA ESPERA UN CAMPO 'cantidad' ---

    for (const cliente in pedidosPorCliente) {
      const pedidosDelCliente = pedidosPorCliente[cliente];
      const hojaCliente = hojasClientes.find(hoja => cliente.includes(hoja));
      
      if (!hojaCliente) {
        if (!clientesNoEncontrados.includes(cliente)) clientesNoEncontrados.push(cliente);
        continue;
      }

      const sheet = workbook.Sheets[hojaCliente];
      const clientesProductos = XLSX.utils.sheet_to_json(sheet, { header: 1 });
      if (!clientesProductos || clientesProductos.length < 3 || !clientesProductos[2][6]) {
        console.warn(`La hoja ${hojaCliente} no tiene la estructura esperada.`);
        continue;
      }

      const nombreEmpresa = clientesProductos[2][6];
      const debeDividir = clientesProductos[2][9] === "DIVIDIR CADA 20 PRODUCTOS";
      const pedidosConsolidados = [];
      
      for (const pedido of pedidosDelCliente) {
        const tipoPedido = pedido.tipoPedido;
        if (tipoPedido === "Aumento De Pedido Anterior (Facturar junto al pedido anterior)") {
          const ultimoPedido = pedidosConsolidados[pedidosConsolidados.length - 1];
          if (ultimoPedido) {
            pedido.productos.forEach(producto => {
              const pExistente = ultimoPedido.productos.find(p => p.nombre === producto.nombre);
              if (pExistente) pExistente.cantidad += producto.cantidad;
              else ultimoPedido.productos.push({...producto});
            });
            ultimoPedido.tiposPedido.push(tipoPedido);
          } else {
            pedidosConsolidados.push({ ...pedido, tiposPedido: [tipoPedido] });
          }
        } else {
          pedidosConsolidados.push({ ...pedido, tiposPedido: [tipoPedido] });
        }
      }

      for (const pedidoConsolidado of pedidosConsolidados) {
        const productosPruebaDisponibles = {}; // Lógica de productos de prueba...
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
            const productoEncontrado = clientesProductos.find((row) => row[0] === nombreProducto);
            
            if (productoEncontrado) {
              return {
                nombre: productoEncontrado[1],
                cantidad: convertirCajasAKg(producto), // Funciona porque 'producto.cantidad' ya es el pesajeReal
                unidad: productoEncontrado[2],
                precio: productoEncontrado[3]
              };
            }
            
            for (let i = 1; i <= 10; i++) { // Lógica de productos de prueba...
              const pruebaKey = `PRUEBA${i}`;
              if (productosPruebaDisponibles[pruebaKey]?.[unidad]) {
                const productoPrueba = productosPruebaDisponibles[pruebaKey][unidad];
                delete productosPruebaDisponibles[pruebaKey][unidad];
                return {
                  nombre: productoPrueba[1],
                  cantidad: producto.cantidad,
                  unidad: productoPrueba[2],
                  precio: productoPrueba[3],
                  nombreOriginal: nombreProducto
                };
              }
            }
            
            productosNoAgregados.push(nombreProducto);
            return null;
          }).filter(Boolean);

          const productosAgrupados = agruparProductos(productosFormateados);
          const datosFactura = { productos: productosAgrupados };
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

    worksheetFormato.columns = [
      { width: 10 }, { width: 30 }, { width: 80 }, 
      { width: 30 }, { width: 30 }, { width: 30 }
    ];

    const buffer = await workbookFormato.xlsx.writeBuffer();
    const blob = new Blob([buffer], { type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    // Nombre de archivo actualizado para evitar confusiones
    a.download = `formato_facturas_ejecucion_${new Date().toISOString().slice(0, 10)}.xlsx`;
    a.click();
    URL.revokeObjectURL(url);

    alert("El formato de facturas ha sido generado correctamente usando el pesaje real.");
    
    if (clientesNoEncontrados.length > 0) {
        alert(`Clientes no encontrados en la lista de facturas: ${clientesNoEncontrados.join(", ")}`);
    }

  } catch (error) {
    console.error("Error generando el formato de facturas:", error);
    alert("Hubo un problema al generar el formato de facturas.");
  }
});

function detectarUnidad(nombreProducto) {
    const nombre = nombreProducto.toLowerCase();
    if (nombre.includes("uni") || nombre.includes("und")) return "UND";
    if (nombre.includes("kg")) return "KG";
    if (nombre.includes("atd")) return "ATD";
    return "KG"; // Default
}

// --- RESTO DE FUNCIONES (Filtros, Borrado por rango, etc.) ---

// Filtrar pedidos
document.getElementById("filter-btn").addEventListener("click", () => {
  const filtroNombre = document.getElementById("filter-name").value;
  const filtroFechaInicio = document.getElementById("filter-start-date").value;
  const filtroFechaFin = document.getElementById("filter-end-date").value;
  const filtroTipoPedido = document.getElementById("filter-tipo-pedido").value;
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

// Confirmar borrado de pedidos de EJECUCIÓN
confirmDeleteBtn.addEventListener("click", async () => {
  const startDate = document.getElementById("modal-start-date").value;
  const endDate = document.getElementById("modal-end-date").value;

  if (!startDate || !endDate) {
    alert("Debes seleccionar ambas fechas.");
    return;
  }

  const fechaInicio = new Date(startDate + "T00:00:00");
  const fechaFin = new Date(endDate + "T23:59:59");

  try {
    const q = query(collection(db, "PLACEHOLDER"), 
      where("status", "==", "activo"),
      where("fecha", ">=", fechaInicio), 
      where("fecha", "<=", fechaFin)
    );
    const querySnapshot = await getDocs(q);
    
    if (querySnapshot.empty) {
      alert("No hay pedidos de ejecución en el rango seleccionado.");
      return;
    }

    // Usamos Swal para una mejor experiencia de usuario
    const result = await Swal.fire({
      title: '¿Archivar pedidos en este rango?',
      text: `Vas a archivar ${querySnapshot.size} pedidos de ejecución.`,
      icon: 'warning',
      showCancelButton: true,
      confirmButtonText: 'Sí, archivar'
    });

    if (result.isConfirmed) {
      const updatePromises = [];
      querySnapshot.forEach((doc) => {
        // CAMBIO CLAVE: Actualizamos el status en lugar de borrar
        updatePromises.push(updateDoc(doc.ref, { status: 'archivado' }));
      });
      
      await Promise.all(deletePromises);

      Swal.fire('¡Archivados!', `${querySnapshot.size} pedidos enviados a la papelera.`, 'success');
        cargarPedidos();
        deleteRangeModal.style.display = "none";
      }

    } catch (error) {
      console.error("Error al borrar pedidos de ejecución:", error);
      alert("Hubo un problema al borrar los pedidos.");
    }
});

// Actualizar el contador de pedidos a borrar (también adaptado)
async function actualizarContadorPedidosABorrar() {
  const startDate = document.getElementById("modal-start-date").value;
  const endDate = document.getElementById("modal-end-date").value;

  if (!startDate || !endDate) {
    document.getElementById("delete-count").textContent = "0";
    return;
  }

  const fechaInicio = new Date(startDate + "T00:00:00");
  const fechaFin = new Date(endDate + "T23:59:59");

  try {
    const q = query(collection(db, "PLACEHOLDER"), where("fecha", ">=", fechaInicio), where("fecha", "<=", fechaFin));
    const querySnapshot = await getDocs(q);
    document.getElementById("delete-count").textContent = querySnapshot.size;
  } catch (error) {
    console.error("Error al contar pedidos de ejecución:", error);
    document.getElementById("delete-count").textContent = "Error";
  }
}

// Añadir los listeners para actualizar el contador
document.getElementById("modal-start-date").addEventListener("change", actualizarContadorPedidosABorrar);
document.getElementById("modal-end-date").addEventListener("change", actualizarContadorPedidosABorrar);



// Carga inicial de pedidos
cargarPedidos();




// Lógica para los botones dentro del modal de opciones de PDF
const pdfBtnOriginal = document.getElementById("pdf-btn-original");
const pdfBtnProyectado = document.getElementById("pdf-btn-proyectado");
const pdfBtnPesaje = document.getElementById("pdf-btn-pesaje");

async function descargarPDFDesdeModal(tipoCantidad, titulo) {
  const pedidoId = pdfModal.dataset.pedidoId;
  if (!pedidoId) return;

  try {
    const docRef = doc(db, "PLACEHOLDER", pedidoId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const pedido = docSnap.data();
      pedido.fecha = pedido.fecha?.toDate();
      generarPDF(pedido, tipoCantidad, titulo); // Llamamos a la función reutilizable
    } else {
      alert("Error: No se pudo encontrar el pedido.");
    }
  } catch (error) {
    console.error("Error al generar PDF:", error);
  } finally {
    pdfModal.style.display = 'none'; // Ocultamos el modal después de la acción
  }
}

pdfBtnOriginal.addEventListener("click", () => descargarPDFDesdeModal('cantidadOriginal', 'Cantidades Originales'));
pdfBtnProyectado.addEventListener("click", () => descargarPDFDesdeModal('cantidadParaElProyectado', 'Cant. Proyectado'));
pdfBtnPesaje.addEventListener("click", () => descargarPDFDesdeModal('pesajeReal', 'Pesaje Real'));

// Listener para cerrar el modal
closePdfModalBtn.addEventListener("click", () => {
    pdfModal.style.display = 'none';
});







// --- LÓGICA DE MANEJO DE MODALES ---

// Referencias a los elementos de AMBOS modales
const excelModal = document.getElementById("excel-options-modal");
const closeExcelModalBtn = document.getElementById("close-excel-modal");
const excelBtnOriginal = document.getElementById("excel-btn-original");
const excelBtnProyectado = document.getElementById("excel-btn-proyectado");
const excelBtnPesaje = document.getElementById("excel-btn-pesaje");

// Función para descargar Excel desde el modal
async function descargarExcelDesdeModal(tipoCantidad) {
  const pedidoId = excelModal.dataset.pedidoId;
  if (!pedidoId) return;
  try {
    const docRef = doc(db, "PLACEHOLDER", pedidoId);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      const pedido = docSnap.data();
      pedido.fecha = pedido.fecha?.toDate();
      await generarExcelDelivery(pedido, tipoCantidad);
    } else {
      alert("Error: No se pudo encontrar el pedido.");
    }
  } catch (error) {
    console.error("Error al generar Excel:", error);
  } finally {
    excelModal.style.display = 'none';
  }
}


// Asignar eventos a los botones del modal de Excel
excelBtnOriginal.addEventListener("click", () => descargarExcelDesdeModal('cantidadOriginal'));
excelBtnProyectado.addEventListener("click", () => descargarExcelDesdeModal('cantidadParaElProyectado'));
excelBtnPesaje.addEventListener("click", () => descargarExcelDesdeModal('pesajeReal'));


closeExcelModalBtn.addEventListener("click", () => {
    excelModal.style.display = 'none';
});

// Cerrar modales al hacer clic fuera
window.addEventListener('click', (event) => {
    if (event.target == pdfModal || event.target == excelModal) {
        pdfModal.style.display = 'none';
        excelModal.style.display = 'none';
    }
});




// AÑADE ESTE CÓDIGO A TUS ARCHIVOS JS DE LOS PANELES

document.getElementById("back-to-menu-btn").addEventListener("click", () => {
  window.location.href = "seleccion.html";
});






// --- LÓGICA DEL MODAL DE SELECCIÓN DE PROYECTADO ---

const proyectadoModal = document.getElementById("proyectado-selection-modal");
const closeProyectadoModalBtn = document.getElementById("close-proyectado-modal");
const proyectadoPedidosList = document.getElementById("proyectado-pedidos-list");
const proyectadoSelectAll = document.getElementById("proyectado-select-all");
const generarProyectadoBtn = document.getElementById("generar-proyectado-btn");

/**
 * Abre el modal y lo llena con la lista de pedidos visibles.
 * @param {Array} pedidos - El array de objetos de pedido (de pedidosVisiblesData).
 */
function abrirModalProyectado(pedidos) {
  proyectadoPedidosList.innerHTML = ""; // Limpiar lista anterior
  
  pedidos.forEach(pedido => {
    const itemDiv = document.createElement("div");
    itemDiv.className = "proyectado-pedido-item";
    
    const checkbox = document.createElement("input");
    checkbox.type = "checkbox";
    checkbox.id = `proyectado-pedido-${pedido.id}`;
    // Guardamos todo el objeto de pedido como un string JSON en el dataset
    checkbox.dataset.pedido = JSON.stringify(pedido); 
    checkbox.checked = true; // Todos los pedidos empiezan seleccionados por defecto
    
    const label = document.createElement("label");
    label.htmlFor = `proyectado-pedido-${pedido.id}`;
    // Usamos toLocaleString para asegurar que la fecha sea legible
    const fechaLegible = pedido.fecha ? new Date(pedido.fecha).toLocaleString('es-PE') : 'Sin fecha';
    label.textContent = `${pedido.cliente} - ${fechaLegible}`;
    
    itemDiv.appendChild(checkbox);
    itemDiv.appendChild(label);
    proyectadoPedidosList.appendChild(itemDiv);
  });
  
  proyectadoSelectAll.checked = true;
  proyectadoModal.style.display = "flex";
}

// Evento para el checkbox "Seleccionar Todos"
proyectadoSelectAll.addEventListener("click", () => {
  const checkboxes = proyectadoPedidosList.querySelectorAll('input[type="checkbox"]');
  checkboxes.forEach(checkbox => {
    checkbox.checked = proyectadoSelectAll.checked;
  });
});

// Evento para el botón final "Generar Proyectado" dentro del modal
generarProyectadoBtn.addEventListener("click", () => {
  const pedidosSeleccionados = [];
  const checkboxes = proyectadoPedidosList.querySelectorAll('input[type="checkbox"]:checked');
  
  checkboxes.forEach(checkbox => {
    // Reconstruimos el objeto de pedido desde el string JSON guardado
    pedidosSeleccionados.push(JSON.parse(checkbox.dataset.pedido));
  });

  if (pedidosSeleccionados.length === 0) {
    alert("No has seleccionado ningún pedido para el proyectado.");
    return;
  }
  
  // Llamamos a la función de exportación, pasándole solo los pedidos que el usuario eligió
  exportarProyectadoExcel(pedidosSeleccionados);
  proyectadoModal.style.display = "none";
});

// Evento para cerrar el modal con el botón 'X'
closeProyectadoModalBtn.addEventListener("click", () => {
  proyectadoModal.style.display = "none";
});


/**
 * Genera el archivo Excel de doble entrada para el proyectado.
 * @param {Array} pedidosParaExportar - El array de pedidos seleccionados por el usuario.
 */
async function exportarProyectadoExcel(pedidosParaExportar) {
  const productos = new Set();
  const pedidosIndividuales = [];

  const pedidosOrdenados = [...pedidosParaExportar].sort((a, b) => new Date(a.fecha) - new Date(b.fecha));

  pedidosOrdenados.forEach((pedido) => {
    const cliente = pedido.cliente;
    const tipoPedido = pedido.tipoPedido;
    const fechaPedido = new Date(pedido.fecha);

    const productosParaProyectado = pedido.productos
      .filter(p => p.cantidadParaElProyectado > 0)
      .map(p => ({
        nombre: p.nombre,
        cantidad: p.cantidadParaElProyectado
      }));

    if (productosParaProyectado.length === 0) return;

    if (tipoPedido === "Nuevo Pedido" || tipoPedido.startsWith("Corrección") || tipoPedido.endsWith("(Facturar Aparte)")) {
      pedidosIndividuales.push({ cliente, productos: productosParaProyectado, fecha: fechaPedido });
    } else if (tipoPedido.includes("Aumento De Pedido Anterior")) {
      const pedidoAnterior = pedidosIndividuales.filter(p => p.cliente === cliente).sort((a, b) => b.fecha - a.fecha)[0];
      if (pedidoAnterior) {
        productosParaProyectado.forEach(producto => {
          const pExistente = pedidoAnterior.productos.find(p => p.nombre === producto.nombre);
          if (pExistente) pExistente.cantidad += producto.cantidad;
          else pedidoAnterior.productos.push(producto);
        });
      } else {
        pedidosIndividuales.push({ cliente, productos: productosParaProyectado, fecha: fechaPedido });
      }
    }

    productosParaProyectado.forEach(p => productos.add(p.nombre));
  });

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
  a.download = "proyeccion_productos_ejecucion.xlsx";
  a.click();
  URL.revokeObjectURL(url);

  alert("El archivo Excel del proyectado se generó correctamente.");
}


// Añade esto a admin-ejecucion.js
document.getElementById("ir-papelera-btn").addEventListener("click", () => {
  window.location.href = "papelera-ejecucion.html";
});