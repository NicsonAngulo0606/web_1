import { db } from './firebase-config.js';
import { 
  collection, 
  addDoc, 
  serverTimestamp, 
  setDoc, 
  doc, 
  getDoc 
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  onAuthStateChanged, 
  signOut 
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";
import ExcelJS from "https://cdn.jsdelivr.net/npm/exceljs@4.4.0/+esm"; // Importar ExcelJS
import * as XLSX from 'https://cdn.sheetjs.com/xlsx-0.20.0/package/xlsx.mjs'; // Importar XLSX para leer archivos Excel

// Declarar variables en el ámbito global
let nombreClienteInput;
let codigoClienteInput;
let validarClienteBtn;
let formularioPedido;
let clienteInput;
let productosContainer;
let agregarProductoBtn;
let agregarManualBtn;
let enviarPedidoBtn;
let modal;
let descargarPdfModalBtn;
let loginContainer;
let sedeContainer;
let sedeSelect;
let cerrarSesionBtn;
let iniciarSesionBtn;
let emailClienteInput;
let passwordClienteInput;

let productosDisponibles = [];
let productosSeleccionados = new Set(); // Para rastrear productos seleccionados

// Función para normalizar texto (eliminar acentos y caracteres diacríticos)
function normalizarTexto(texto) {
  if (!texto) return ""; // Si el texto es undefined o null, devolver un string vacío
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Función para obtener las sedes desde el archivo Excel
async function obtenerSedesDesdeExcel(correo) {
  try {
    const url = "./clientes_sedes.xlsx";
    const response = await fetch(url);
    const arrayBuffer = await response.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: "array" });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];
    const data = XLSX.utils.sheet_to_json(worksheet);

    // Buscar el cliente por correo
    const cliente = data.find(row => row.Correo === correo);

    if (cliente) {
      // Si el cliente existe pero no tiene NombreCliente
      if (!cliente.NombreCliente) {
        // Obtener todas las sedes dinámicamente
        const sedes = [];
        for (const key in cliente) {
          if (key.startsWith("Sede") && cliente[key]) {
            // Eliminar espacios iniciales y finales del nombre de la sede
            const sedeLimpia = cliente[key].trim();
            if (sedeLimpia) {
              sedes.push(sedeLimpia);
            }
          }
        }

        // Si solo tiene una sede, usar esa sede como nombre
        if (sedes.length === 1) {
          return { nombreCliente: sedes[0], sedes: [] };
        }
        // Si tiene múltiples sedes, devolver sedes para selección
        else if (sedes.length > 1) {
          return { nombreCliente: "", sedes: sedes };
        }
        // Si no tiene sedes (caso improbable porque estamos en este bloque)
        else {
          return null;
        }
      }
      // Caso normal donde sí tiene NombreCliente
      else {
        const nombreCliente = cliente.NombreCliente;
        const sedes = [];
        for (const key in cliente) {
          if (key.startsWith("Sede") && cliente[key]) {
            sedes.push(cliente[key]);
          }
        }
        return { nombreCliente, sedes };
      }
    } else {
      console.error("Cliente no encontrado en el archivo Excel.");
      return null;
    }
  } catch (error) {
    console.error("Error al leer el archivo Excel:", error);
    return null;
  }
}

// Función para actualizar el contador de productos
function actualizarContadorProductos() {
  const productos = document.querySelectorAll(".producto");
  const contadorProductos = document.getElementById("contador-productos");
  contadorProductos.textContent = `Productos agregados: ${productos.length}`;
}

document.addEventListener("DOMContentLoaded", () => {
  // Asignar elementos del DOM a las variables globales
  nombreClienteInput = document.getElementById("nombre-cliente");
  codigoClienteInput = document.getElementById("codigo-cliente");
  validarClienteBtn = document.getElementById("validar-cliente");
  formularioPedido = document.getElementById("formulario-pedido");

  clienteInput = document.getElementById("cliente");
  productosContainer = document.getElementById("productos-container");
  agregarProductoBtn = document.getElementById("agregar-producto");
  agregarManualBtn = document.getElementById("agregar-manual");
  enviarPedidoBtn = document.getElementById("enviar-pedido");
  modal = document.getElementById("modal-confirmacion");
  descargarPdfModalBtn = document.getElementById("descargar-pdf-modal");

  loginContainer = document.getElementById("login-container");
  sedeContainer = document.getElementById("sede-container");
  sedeSelect = document.getElementById("sede-select");
  cerrarSesionBtn = document.getElementById("cerrar-sesion");
  iniciarSesionBtn = document.getElementById("iniciar-sesion");
  emailClienteInput = document.getElementById("email-cliente");
  passwordClienteInput = document.getElementById("password-cliente");

  // Panel de restricción por horario
  const panelHorario = document.getElementById('panel-horario');
  const btnHorarioCerrar = document.getElementById('btn-horario-cerrar');
  if (btnHorarioCerrar) {
    btnHorarioCerrar.addEventListener('click', async () => {
      await signOut(getAuth());
      window.location.reload();
    });
  }

  // Manejar el clic en el botón de iniciar sesión
  iniciarSesionBtn.addEventListener("click", async () => {
    const email = emailClienteInput.value.trim();
    const password = passwordClienteInput.value.trim();

    if (!email || !password) {
      alert("Por favor, ingresa tu correo y contraseña.");
      return;
    }

    try {
      const auth = getAuth();
      const userCredential = await signInWithEmailAndPassword(auth, email, password);
      const user = userCredential.user;

      console.log("Usuario autenticado:", user);

      // Verificar si el usuario es un administrador
      const admin = await esAdmin(email);

      if (admin) {
        // Si es un administrador, mostrar el formulario con el campo de "Nombre de Cliente" habilitado
        mostrarFormularioPedido("", "", true); // Nombre vacío, sede vacía, esAdmin = true
      } else {
        // Si no es un administrador, obtener las sedes desde el archivo Excel
        const sedesData = await obtenerSedesDesdeExcel(email);

        if (sedesData) {
          const { nombreCliente, sedes } = sedesData;

          if (sedes.length > 1) {
            // Mostrar selector de sedes
            sedeContainer.style.display = "block";
            sedeSelect.innerHTML = `<option value="">Seleccionar sede</option>` + sedes.map(sede => `<option value="${sede}">${sede}</option>`).join("");

            // Manejar la selección de sede
            sedeSelect.addEventListener("change", () => {
              const sedeSeleccionada = sedeSelect.value;
              if (sedeSeleccionada) {
                mostrarFormularioPedido(nombreCliente, sedeSeleccionada);
              } else {
                formularioPedido.style.display = "none"; // Ocultar el formulario si no se selecciona una sede
              }
            });
          } else if (sedes.length === 1) {
            // Solo una sede, pasar directamente al formulario
            mostrarFormularioPedido(nombreCliente, sedes[0]);
          } else {
            // No hay sedes, mostrar solo el nombre del cliente
            mostrarFormularioPedido(nombreCliente);
          }
        } else {
          alert("No se encontraron sedes para este cliente.");
        }
      }
    } catch (error) {
      console.error("Error al iniciar sesión:", error);
      alert("Error al iniciar sesión. Verifica tus credenciales.");
    }
  });

  // Manejar el clic en el botón de cerrar sesión
  cerrarSesionBtn.addEventListener("click", cerrarSesion);

  // Verificar el estado de autenticación al cargar la página
  onAuthStateChanged(getAuth(), async (user) => {
    if (user) {
      // Verificar restricción de horario
      const restringido = await verificarRestriccionHorario(user.email);
      if (restringido) return;

      console.log("Usuario autenticado:", user);
      loginContainer.style.display = "none";
      cerrarSesionBtn.style.display = "block";
  
      const sedesData = await obtenerSedesDesdeExcel(user.email);
  
      if (sedesData) {
        const { nombreCliente, sedes } = sedesData;
  
        // Caso donde no hay NombreCliente pero hay sedes
        if (!nombreCliente && sedes.length > 0) {
          if (sedes.length === 1) {
            // Solo una sede, usar directamente como nombre
            mostrarFormularioPedido(sedes[0]);
          } else {
            // Múltiples sedes, mostrar selector
            sedeContainer.style.display = "block";
            sedeSelect.innerHTML = `<option value="">Seleccionar sede</option>` + 
              sedes.map(sede => `<option value="${sede}">${sede}</option>`).join("");
  
              sedeSelect.addEventListener("change", () => {
                const sedeSeleccionada = sedeSelect.value.trim(); // Aseguramos que no tenga espacios
                if (sedeSeleccionada) {
                  mostrarFormularioPedido("", sedeSeleccionada); // Pasamos "" como nombreCliente
                } else {
                  formularioPedido.style.display = "none";
                }
              });
          }
        }
        // Caso normal con NombreCliente
        else if (nombreCliente) {
          if (sedes.length > 1) {
            sedeContainer.style.display = "block";
            sedeSelect.innerHTML = `<option value="">Seleccionar sede</option>` + 
              sedes.map(sede => `<option value="${sede}">${sede}</option>`).join("");
  
            sedeSelect.addEventListener("change", () => {
              const sedeSeleccionada = sedeSelect.value;
              if (sedeSeleccionada) {
                mostrarFormularioPedido(`${nombreCliente} ${sedeSeleccionada}`);
              } else {
                formularioPedido.style.display = "none";
              }
            });
          } else if (sedes.length === 1) {
            mostrarFormularioPedido(`${nombreCliente} ${sedes[0]}`);
          } else {
            mostrarFormularioPedido(nombreCliente);
          }
        } else {
          alert("No se encontraron datos válidos para este cliente.");
        }
      } else {
        alert("No se encontraron sedes para este cliente.");
      }
    } else {
      console.log("No hay usuario autenticado.");
      loginContainer.style.display = "block";
      sedeContainer.style.display = "none";
      formularioPedido.style.display = "none";
      cerrarSesionBtn.style.display = "none";
    }
  });

  // --- Restricción por horario ---
  async function verificarRestriccionHorario(email) {
    
    const docRef = doc(db, 'PLACEHOLDER', email);
    const docSnap = await getDoc(docRef);
    if (docSnap.exists()) {
      // Obtener hora de Lima-Perú (GMT-5)
      const ahora = new Date();
      // Convertir a hora de Lima-Perú
      const utc = ahora.getTime() + (ahora.getTimezoneOffset() * 60000);
      const lima = new Date(utc - (5 * 60 * 60000));
      const hora = lima.getHours();
      if (hora >= 16) {
        // Mostrar panel y ocultar todo lo demás
        document.querySelector('.container').style.display = 'none';
        if (panelHorario) panelHorario.style.display = 'flex';
        // ELIMINAR el panel de autorización del DOM
      const panelAutorizacion = document.getElementById('panel-autorizacion');
      if (panelAutorizacion) panelAutorizacion.remove();
      return true;
      }
    }
    // Si no hay restricción, ocultar panel y mostrar todo
    if (panelHorario) panelHorario.style.display = 'none';
    const cont = document.querySelector('.container');
    if (cont) cont.style.display = '';
    return false;
  }


  // Agregar un producto de la lista desplegable
  agregarProductoBtn.addEventListener("click", () => {
    agregarProducto(false); // false = producto de la lista
  });

  // Agregar un producto manual
  agregarManualBtn.addEventListener("click", () => {
    agregarProducto(true); // true = producto manual
  });

  // Enviar pedido
  enviarPedidoBtn.addEventListener("click", async () => {
    if (!validarFormulario()) return;

    // Mostrar el modal de confirmación
    modal.style.display = "flex";

    // Cambiar el texto del botón si es un delivery
    if (clienteInput.value.includes("DELIVERY")) {
      descargarPdfModalBtn.textContent = "Descargar EXCEL";
    } else {
      descargarPdfModalBtn.textContent = "Descargar PDF";
    }

    // Guardar el pedido en Firestore
    await guardarPedido();
  });

  // Descargar PDF o Excel desde el modal
  descargarPdfModalBtn.addEventListener("click", async () => {
    if (clienteInput.value.includes("DELIVERY")) {
      // Crear el objeto `pedido` con los datos del formulario
      const pedido = {
        cliente: clienteInput.value.trim(),
        productos: [],
      };

      // Recopilar los productos del formulario
      document.querySelectorAll(".producto").forEach((producto) => {
        const nombre = producto.querySelector(".producto-nombre")?.value || producto.querySelector(".producto-nombre-manual")?.value;
        const cantidad = Number(producto.querySelector(".producto-cantidad").value);
        const descripcion = producto.querySelector(".producto-descripcion").value;

        pedido.productos.push({
          nombre: nombre,
          cantidad: cantidad,
          descripcion: descripcion,
        });
      });

      // Llamar a la función con el objeto `pedido`
      await generarExcelDelivery(pedido);
    } else {
      generarPDF();
    }
    modal.style.display = "none";
  });

  // Ocultar sugerencias cuando se cambie el tamaño de la pantalla
  window.addEventListener("resize", () => {
    const sugerenciasContainers = document.querySelectorAll(".sugerencias-container");
    sugerenciasContainers.forEach((sugerenciasContainer) => {
      sugerenciasContainer.style.display = "none"; // Ocultar todas las sugerencias
    });
  });

  // Ocultar sugerencias cuando se haga clic fuera del campo de entrada o del contenedor de sugerencias
  document.addEventListener("click", (event) => {
    const esClickEnCampo = event.target.closest(".producto-nombre");
    const esClickEnSugerencias = event.target.closest(".sugerencias-container");

    if (!esClickEnCampo && !esClickEnSugerencias) {
      const sugerenciasContainers = document.querySelectorAll(".sugerencias-container");
      sugerenciasContainers.forEach((sugerenciasContainer) => {
        sugerenciasContainer.style.display = "none"; // Ocultar todas las sugerencias
      });
    }
  });

  // Actualizar el contador de productos al cargar la página
  actualizarContadorProductos();

});

// Función para verificar si el usuario es un administrador
async function esAdmin(email) {
  try {
    const adminDocRef = doc(db, "PLACEHOLDER", email); // Usamos el correo como ID del documento
    const adminDoc = await getDoc(adminDocRef);
    return adminDoc.exists(); // Devuelve true si el usuario es un administrador
  } catch (error) {
    console.error("Error al verificar si el usuario es administrador:", error);
    return false;
  }
}

// Función para mostrar el formulario de pedido con el nombre del cliente y la sede seleccionada
function mostrarFormularioPedido(nombreCliente, sedeSeleccionada = "", esAdmin = false) {
  formularioPedido.style.display = "block";

  // Determinar el valor final para el campo cliente
  let nombreCompleto;
  if (sedeSeleccionada) {
    // Si hay sede seleccionada y nombreCliente no está vacío
    nombreCompleto = nombreCliente ? `${nombreCliente} ${sedeSeleccionada}` : sedeSeleccionada;
  } else {
    // Si no hay sede seleccionada, usar solo el nombreCliente (que podría ser una sede si no tenía nombreCliente)
    nombreCompleto = nombreCliente;
  }

  // Eliminar espacios al inicio y final
  nombreCompleto = nombreCompleto.trim();
  
  clienteInput.value = nombreCompleto;
  clienteInput.disabled = !esAdmin;

  // Resto de la función permanece igual...
  const cargarProductos = (nombre) => {
    const archivo = obtenerArchivoProductos(nombre);
    fetch(`productos/${archivo}.txt`)
      .then((response) => {
        if (!response.ok) {
          throw new Error("Archivo no encontrado");
        }
        return response.text();
      })
      .then((text) => {
        productosDisponibles = text.split("\n").map((p) => p.trim()).filter((p) => p);
        console.log("Productos cargados:", productosDisponibles);
      })
      .catch((error) => {
        console.error("Error al cargar productos:", error);
        productosDisponibles = [];
      });
  };

  cargarProductos(nombreCompleto);

  if (esAdmin) {
    clienteInput.addEventListener("input", () => {
      const nombreIngresado = clienteInput.value.trim();
      cargarProductos(nombreIngresado);
    });
  }
}

function agregarProducto(esManual) {
  const nuevoProducto = document.createElement("div");
  nuevoProducto.classList.add("producto");

  if (esManual) {
    // Si es manual, mostrar un campo de texto normal
    nuevoProducto.innerHTML = `
      <div class="nombre-producto-container">
        <input type="text" class="producto-nombre-manual" placeholder="Nombre del producto" required>
      </div>
      <input type="number" class="producto-cantidad" placeholder="Cantidad" required step="0.001" min="0.001">
      <input type="text" class="producto-descripcion" placeholder="Descripción (Opcional)">
      <button class="eliminar-producto" title="¿Eliminar este producto?">Eliminar Producto</button>
      <span class="error-message"></span>
    `;

    // Validar que solo se ingresen letras y espacios
    const inputManual = nuevoProducto.querySelector(".producto-nombre-manual");
    inputManual.addEventListener("input", (e) => {
      const valor = e.target.value;
      const soloTexto = valor.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ\s]/g, ""); // Elimina números y caracteres no deseados
      e.target.value = soloTexto; // Actualiza el valor del campo
    });
  } else {
    // Si no es manual, mostrar un campo de texto con autocompletado
    nuevoProducto.innerHTML = `
      <div class="nombre-producto-container">
        <input type="text" class="producto-nombre" placeholder="Buscar producto..." required>
        <div class="sugerencias-container"></div>
      </div>
      <input type="number" class="producto-cantidad" placeholder="Cantidad" required step="0.001" min="0.001">
      <input type="text" class="producto-descripcion" placeholder="Descripción (Opcional)">
      <button class="eliminar-producto" title="¿Eliminar este producto?">Eliminar Producto</button>
      <span class="error-message"></span>
    `;

    // Configurar el autocompletado
    const productoInput = nuevoProducto.querySelector(".producto-nombre");
    const sugerenciasContainer = nuevoProducto.querySelector(".sugerencias-container");

    productoInput.addEventListener("input", () => {
      const texto = productoInput.value.trim();
      const textoNormalizado = normalizarTexto(texto);
      const sugerencias = productosDisponibles.filter((producto) =>
        normalizarTexto(producto).includes(textoNormalizado)
      );

      mostrarSugerencias(sugerencias, productoInput, sugerenciasContainer);
    });

    // Forzar la selección de una sugerencia
    productoInput.addEventListener("blur", () => {
      const valor = productoInput.value.trim();
      if (!productosDisponibles.some((p) => normalizarTexto(p) === normalizarTexto(valor))) {
        productoInput.value = ""; // Limpiar el campo si no coincide con una sugerencia
      }
    });
  }

  // Validar que la cantidad sea mayor a 0
  const cantidadInput = nuevoProducto.querySelector(".producto-cantidad");
  cantidadInput.addEventListener("input", () => {
    const valor = parseFloat(cantidadInput.value);
    if (isNaN(valor) || valor <= 0) {
      cantidadInput.setCustomValidity("La cantidad debe ser mayor a 0.");
    } else {
      cantidadInput.setCustomValidity("");
    }
  });

  productosContainer.appendChild(nuevoProducto);

  // Actualizar el contador de productos
  actualizarContadorProductos();

  // Eliminar producto con confirmación
  nuevoProducto.querySelector(".eliminar-producto").addEventListener("click", () => {
    const nombre = nuevoProducto.querySelector(".producto-nombre")?.value || nuevoProducto.querySelector(".producto-nombre-manual")?.value;
    if (confirm(`¿Deseas eliminar "${nombre}"?`)) {
      productosContainer.removeChild(nuevoProducto);
      // Actualizar el contador de productos después de eliminar
      actualizarContadorProductos();
    }
  });
}

function mostrarSugerencias(sugerencias, productoInput, sugerenciasContainer) {
  sugerenciasContainer.innerHTML = ""; // Limpiar sugerencias anteriores

  const textoNormalizado = normalizarTexto(productoInput.value.trim());

  if (sugerencias.length > 0 && textoNormalizado !== "") {
    sugerenciasContainer.style.display = "block"; // Mostrar el contenedor de sugerencias
  } else {
    sugerenciasContainer.style.display = "none"; // Ocultar el contenedor si no hay sugerencias o el campo está vacío
  }

  sugerencias.forEach((sugerencia) => {
    const div = document.createElement("div");
    div.textContent = sugerencia;

    div.addEventListener("click", () => {
      productoInput.value = sugerencia; // Seleccionar la sugerencia
      sugerenciasContainer.innerHTML = ""; // Limpiar sugerencias
      sugerenciasContainer.style.display = "none"; // Ocultar el contenedor
    });

    sugerenciasContainer.appendChild(div);
  });
}

function generarPDF() {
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
  doc.text(`Cliente: ${clienteInput.value}`, margin, y);
  y += lineHeight;

  const tipoPedido = document.querySelector('input[name="tipoPedido"]:checked').value;
  doc.text(`Tipo de Pedido: ${tipoPedido}`, margin, y);
  y += lineHeight;

  // Fecha y hora
  const ahora = new Date();
  const opciones = { timeZone: "America/Lima", hour12: true };
  const fechaHora = ahora.toLocaleString("es-PE", opciones);
  doc.text(`Fecha y Hora: ${fechaHora}`, margin, y);
  y += lineHeight * 2;

  // Lista de productos en dos columnas
  let column = 0;
  let x = margin;

  document.querySelectorAll(".producto").forEach((producto) => {
    const nombre = producto.querySelector(".producto-nombre")?.value || producto.querySelector(".producto-nombre-manual")?.value;
    const cantidad = producto.querySelector(".producto-cantidad").value;
    const descripcion = producto.querySelector(".producto-descripcion").value;

    // Verificar si el producto está en la lista de productos disponibles
    const productoNoListado = !productosDisponibles.includes(nombre);
    const nombreConNL = productoNoListado ? `${nombre} [NL]` : nombre;

    // Formatear el texto del producto
    const textoProducto = descripcion
      ? `${cantidad} - ${nombreConNL} (${descripcion})`
      : `${cantidad} - ${nombreConNL}`;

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
  doc.save("pedido.pdf");
}



// Función para detectar la unidad de medida
function detectarUnidad(nombreProducto) {
  const nombre = nombreProducto.toLowerCase();
  if (nombre.includes("uni") || nombre.includes("und") || nombre.includes("unidad") || nombre.includes("unidades")) {
    return "UND";
  } else if (nombre.includes("kg") || nombre.includes("kilogramo")) {
    return "KG";
  } else if (nombre.includes("atd") || nombre.includes("atado")) {
    return "ATD";
  } else {
    return "KG"; // Por defecto
  }
}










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
    worksheetDelivery.mergeCells("A1:G1"); // Ajustar a 7 columnas ahora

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
      "BCP: ",
      "SCOTIABANK: ",
      "BBVA CONTINENTAL: ",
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

    Swal.fire("¡Éxito!", "El archivo de delivery ha sido generado correctamente.", "success");
  } catch (error) {
    console.error("Error generando el archivo de delivery:", error);
    Swal.fire("¡Error!", "Hubo un problema al generar el archivo de delivery.", "error");
  }
}

function validarFormulario() {
  let valido = true;

  // Validar nombre del cliente
  if (!clienteInput.value.trim()) {
    document.getElementById("cliente-error").textContent = "El nombre del cliente es requerido.";
    valido = false;
  } else {
    document.getElementById("cliente-error").textContent = "";
  }

  // Validar que haya al menos un producto
  const productos = document.querySelectorAll(".producto");
  if (productos.length === 0) {
    alert("Debes agregar al menos un producto para enviar el pedido.");
    return false; // No hay productos, no se puede enviar el pedido
  }

  // Validar cada producto
  const nombresProductos = [];
  const productosDuplicados = new Set(); // Para rastrear productos duplicados

  productos.forEach((producto, index) => {
    const nombre = producto.querySelector(".producto-nombre")?.value || producto.querySelector(".producto-nombre-manual")?.value;
    const cantidadInput = producto.querySelector(".producto-cantidad");
    const cantidad = parseFloat(cantidadInput.value);
    const errorMessage = producto.querySelector(".error-message");

    if (!nombre || isNaN(cantidad) || cantidad <= 0) {
      errorMessage.textContent = "El nombre y la cantidad (mayor a 0) son requeridos.";
      valido = false;
    } else {
      errorMessage.textContent = "";
    }

    // Verificar duplicados
    const nombreNormalizado = normalizarTexto(nombre);
    if (nombresProductos.includes(nombreNormalizado)) {
      productosDuplicados.add(nombre); // Agregar a la lista de duplicados
      valido = false;
    } else {
      nombresProductos.push(nombreNormalizado); // Agregar a la lista de nombres
    }
  });

  // Mostrar alerta si hay productos duplicados
  if (productosDuplicados.size > 0) {
    const mensajeDuplicados = Array.from(productosDuplicados).join(", ");
    alert(`Los siguientes productos están duplicados: ${mensajeDuplicados}`);
  }

  return valido;
}

function obtenerArchivoProductos(cliente) {
  const clienteUpper = cliente.toUpperCase();
  if (clienteUpper.includes("DON MAMINO")) return "productos_don_mamino";
  if (clienteUpper.includes("ANTOJERIA")) return "productos_antojeria";
  if (clienteUpper.includes("AQP")) return "productos_aqp";
  return "productos_general";
}

// REEMPLAZA TU FUNCIÓN guardarPedido() ACTUAL CON ESTA VERSIÓN MODIFICADA
// REEMPLAZA ESTA FUNCIÓN EN TU ARCHIVO script.js (versión con alert)
async function guardarPedido() {
  const cliente = clienteInput.value.trim();
  const tipoPedidoElement = document.querySelector('input[name="tipoPedido"]:checked');
  if (!tipoPedidoElement) {
    console.error("No se encontró un tipo de pedido seleccionado.");
    alert("Por favor, selecciona un tipo de pedido.");
    return;
  }
  const tipoPedido = tipoPedidoElement.value;

  const productosOriginales = [];

  document.querySelectorAll(".producto").forEach((producto) => {
    const nombre = producto.querySelector(".producto-nombre")?.value || producto.querySelector(".producto-nombre-manual")?.value;
    const cantidad = Number(producto.querySelector(".producto-cantidad").value);
    const descripcion = producto.querySelector(".producto-descripcion").value;
    const productoNoListado = !productosDisponibles.includes(nombre);
    const nombreConNL = productoNoListado ? `${nombre} [NL]` : nombre;

    productosOriginales.push({
      nombre: nombreConNL,
      cantidad: cantidad,
      descripcion: descripcion,
    });
  });

  const nombreClienteFormateado = cliente.replace(/\s+/g, "_").toUpperCase();
  const marcaTiempo = new Date().getTime();
  const pedidoId = `pedido_${nombreClienteFormateado}_${marcaTiempo}`;

  const pedidoOriginal = {
    cliente: cliente,
    fecha: serverTimestamp(),
    tipoPedido: tipoPedido,
    status: 'activo', // <-- Campo para la papelera
    productos: productosOriginales,
  };

  const pedidoCopia = {
    cliente: cliente,
    fecha: serverTimestamp(),
    tipoPedido: tipoPedido,
    facturado: false,
    estado: 'Pendiente',
    status: 'activo', // <-- Campo para la papelera
    productos: productosOriginales.map(p => ({
      nombre: p.nombre,
      descripcion: p.descripcion,
      cantidadOriginal: p.cantidad,
      pesajeReal: p.cantidad,
      cantidadParaElProyectado: p.cantidad,
    })),
  };

  try {
    const pedidoOriginalRef = doc(db, "PLACEHOLDER", pedidoId);
    const pedidoCopiaRef = doc(db, "PLACEHOLDER", pedidoId);
    
    await Promise.all([
      setDoc(pedidoOriginalRef, pedidoOriginal),
      setDoc(pedidoCopiaRef, pedidoCopia)
    ]);

    console.log("Pedido original y copia guardados correctamente con ID:", pedidoId);
    // Mantenemos el alert original para el cliente
    alert("Pedido enviado y guardado correctamente.");

  } catch (error) {
    console.error("Error al guardar el pedido y su copia:", error);
    // Mantenemos el alert original para el cliente
    alert("Hubo un error al guardar el pedido. Inténtalo de nuevo.");
  }
}

// Función para cerrar sesión
async function cerrarSesion() {
  try {
    await signOut(getAuth());
    console.log("Sesión cerrada correctamente.");
    alert("Has cerrado sesión correctamente.");

    // Limpiar productos y reiniciar panel de pedido
    if (productosContainer) {
      productosContainer.innerHTML = "";
    }
    if (typeof productosSeleccionados !== 'undefined') {
      productosSeleccionados.clear();
    }
    // Si tienes un contador de productos, actualízalo también
    if (typeof actualizarContadorProductos === 'function') {
      actualizarContadorProductos();
    }

    // Ocultar elementos y mostrar el formulario de inicio de sesión
    loginContainer.style.display = "block";
    sedeContainer.style.display = "none";
    formularioPedido.style.display = "none";
    cerrarSesionBtn.style.display = "none";
  } catch (error) {
    console.error("Error al cerrar sesión:", error);
    alert("Hubo un error al cerrar sesión. Inténtalo de nuevo.");
  }
}