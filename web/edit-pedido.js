import { db, doc, getDoc, updateDoc } from './firebase-config.js';

// Obtener el ID del pedido de la URL
const urlParams = new URLSearchParams(window.location.search);
const pedidoId = urlParams.get('id');

if (!pedidoId) {
  Swal.fire("Error", "No se encontró el ID del pedido.", "error");
  window.location.href = "admin.html"; // Redirigir si no hay ID
}

// Elementos del DOM
const clienteInput = document.getElementById("cliente");
const productosContainer = document.getElementById("productos-container");
const agregarProductoBtn = document.getElementById("agregar-producto");
const agregarManualBtn = document.getElementById("agregar-manual");
const guardarCambiosBtn = document.getElementById("guardar-cambios");
const modal = document.getElementById("modal-confirmacion");
const volverAlPanelBtn = document.getElementById("volver-al-panel");

let productosDisponibles = [];
let productosSeleccionados = new Set(); // Para rastrear productos seleccionados

// Función para normalizar texto (eliminar acentos y caracteres diacríticos)
function normalizarTexto(texto) {
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Cargar los datos del pedido
async function cargarPedido() {
  try {
    const docRef = doc(db, "PLACEHOLDER", pedidoId);
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const pedido = docSnap.data();

      // Mostrar la información del pedido
      clienteInput.value = pedido.cliente || "Cliente no disponible";
      document.querySelector(`input[name="tipoPedido"][value="${pedido.tipoPedido}"]`).checked = true;

      // Cargar productos disponibles según el cliente
      const archivo = obtenerArchivoProductos(pedido.cliente);
      await cargarProductosDisponibles(archivo);

      // Mostrar los productos del pedido
      pedido.productos.forEach((producto) => {
        agregarProducto(false, producto.nombre, producto.cantidad, producto.descripcion);
      });
    } else {
      Swal.fire("Error", "El pedido no existe.", "error");
      window.location.href = "admin.html";
    }
  } catch (error) {
    console.error("Error al cargar el pedido:", error);
    Swal.fire("Error", "Hubo un problema al cargar el pedido.", "error");
  }
}

// Cargar productos disponibles desde el archivo .txt
async function cargarProductosDisponibles(archivo) {
  try {
    const response = await fetch(`productos/${archivo}.txt`);
    if (!response.ok) throw new Error("Archivo no encontrado");
    const text = await response.text();
    productosDisponibles = text.split("\n").map((p) => p.trim()).filter((p) => p);
  } catch (error) {
    console.error("Error al cargar productos:", error);
    productosDisponibles = [];
  }
}

// Agregar un producto a la lista
function agregarProducto(esManual, nombre = "", cantidad = "", descripcion = "") {
  const nuevoProducto = document.createElement("div");
  nuevoProducto.classList.add("producto");

  if (esManual) {
    // Si es manual, mostrar un campo de texto normal
    nuevoProducto.innerHTML = `
      <div class="nombre-producto-container">
        <input type="text" class="producto-nombre-manual" placeholder="Nombre del producto" value="${nombre}" required>
      </div>
      <input type="number" class="producto-cantidad" placeholder="Cantidad" value="${cantidad}" required step="0.001" min="0.001">
      <input type="text" class="producto-descripcion" placeholder="Descripción (Opcional)" value="${descripcion}">
      <button class="eliminar-producto" title="¿Eliminar este producto?">Eliminar Producto</button>
      <span class="error-message"></span>
    `;

    // Validar que solo se ingresen letras y espacios
    const inputManual = nuevoProducto.querySelector(".producto-nombre-manual");
    inputManual.addEventListener("input", (e) => {
      const valor = e.target.value;
      const soloTexto = valor.replace(/[^a-zA-ZáéíóúÁÉÍÓÚñÑ\s]/g, "");
      e.target.value = soloTexto;
    });
  } else {
    // Si no es manual, mostrar un campo de texto con autocompletado
    nuevoProducto.innerHTML = `
      <div class="nombre-producto-container">
        <input type="text" class="producto-nombre" placeholder="Buscar producto..." value="${nombre}" required>
        <div class="sugerencias-container"></div>
      </div>
      <input type="number" class="producto-cantidad" placeholder="Cantidad" value="${cantidad}" required step="0.001" min="0.001">
      <input type="text" class="producto-descripcion" placeholder="Descripción (Opcional)" value="${descripcion}">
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
      if (valor && !productosDisponibles.some((p) => normalizarTexto(p) === normalizarTexto(valor))) {
        productoInput.value = "";
      }
    });
  }

  // Validar que la cantidad sea mayor a 0
  const cantidadInput = nuevoProducto.querySelector(".producto-cantidad");
  cantidadInput.addEventListener("input", () => {
    const valor = parseFloat(cantidadInput.value);
    const errorMessage = nuevoProducto.querySelector(".error-message");
    
    if (isNaN(valor)) {
      errorMessage.textContent = "La cantidad debe ser un número válido.";
    } else if (valor <= 0) {
      errorMessage.textContent = "La cantidad debe ser mayor a 0.";
    } else {
      errorMessage.textContent = "";
    }
  });

  productosContainer.appendChild(nuevoProducto);

  // Eliminar producto con confirmación
  nuevoProducto.querySelector(".eliminar-producto").addEventListener("click", () => {
    const nombreActual = nuevoProducto.querySelector(".producto-nombre")?.value || nuevoProducto.querySelector(".producto-nombre-manual")?.value || "este producto";
    if (confirm(`¿Deseas eliminar "${nombreActual}"?`)) {
      productosContainer.removeChild(nuevoProducto);
    }
  });
}



// Mostrar sugerencias de productos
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

// Función para validar los productos
function validarProductos() {
  let valido = true;
  const nombresProductos = [];
  const productosDuplicados = new Set();

  document.querySelectorAll(".producto").forEach((producto) => {
    const nombre = producto.querySelector(".producto-nombre")?.value || producto.querySelector(".producto-nombre-manual")?.value;
    const cantidadInput = producto.querySelector(".producto-cantidad");
    const cantidad = cantidadInput.value;
    const errorMessage = producto.querySelector(".error-message");

    // Validar nombre
    if (!nombre.trim()) {
      errorMessage.textContent = "El nombre del producto es requerido.";
      valido = false;
    }
    // Validar cantidad
    else if (!cantidad.trim()) {
      errorMessage.textContent = "La cantidad es requerida.";
      valido = false;
    } 
    else if (isNaN(cantidad) || parseFloat(cantidad) <= 0) {
      errorMessage.textContent = "La cantidad debe ser un número mayor a 0.";
      valido = false;
    } 
    else {
      errorMessage.textContent = "";
    }

    // Validar duplicados (normalizando el nombre)
    const nombreNormalizado = normalizarTexto(nombre);
    if (nombresProductos.includes(nombreNormalizado)) {
      productosDuplicados.add(nombre);
      valido = false;
    } else {
      nombresProductos.push(nombreNormalizado);
    }
  });

  if (productosDuplicados.size > 0) {
    const mensajeDuplicados = Array.from(productosDuplicados).join(", ");
    alert(`Los siguientes productos están duplicados: ${mensajeDuplicados}`);
  }

  return valido;
}

// Guardar los cambios del pedido
async function guardarCambios() {
  if (!validarFormulario() || !validarProductos()) return; // Validar formulario y productos

  const cliente = clienteInput.value.trim();
  const tipoPedido = document.querySelector('input[name="tipoPedido"]:checked').value;
  const productos = [];

  // Recopilar los productos del pedido
  document.querySelectorAll(".producto").forEach((producto) => {
    const nombre = producto.querySelector(".producto-nombre")?.value || producto.querySelector(".producto-nombre-manual")?.value;
    const cantidad = Number(producto.querySelector(".producto-cantidad").value);
    const descripcion = producto.querySelector(".producto-descripcion").value;

    productos.push({ nombre, cantidad, descripcion });
  });

  try {
    // Guardar los cambios en Firebase
    await updateDoc(doc(db, "PLACEHOLDER", pedidoId), {
      cliente,
      tipoPedido,
      productos,
    });

    // Mostrar el modal de confirmación
    modal.style.display = "flex";
  } catch (error) {
    console.error("Error al guardar el pedido:", error);
    Swal.fire("Error", "Hubo un problema al guardar el pedido.", "error");
  }
}

// Validar el formulario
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
    alert("Debes agregar al menos un producto para guardar el pedido.");
    return false;
  }

  return valido;
}

// Obtener el archivo de productos según el cliente
function obtenerArchivoProductos(cliente) {
  const clienteUpper = cliente.toUpperCase();
  if (clienteUpper.includes("DON MAMINO")) return "productos_don_mamino";
  if (clienteUpper.includes("ANTOJERIA")) return "productos_antojeria";
  if (clienteUpper.includes("AQP")) return "productos_aqp";
  return "productos_general";
}

// Eventos
document.addEventListener("DOMContentLoaded", () => {
  cargarPedido();

  agregarProductoBtn.addEventListener("click", () => {
    agregarProducto(false);
  });

  agregarManualBtn.addEventListener("click", () => {
    agregarProducto(true);
  });

  guardarCambiosBtn.addEventListener("click", guardarCambios);

  volverAlPanelBtn.addEventListener("click", () => {
    window.location.href = "admin.html";
  });
});