import { db } from './firebase-config.js';
import { doc, getDoc, updateDoc } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";

const marcarModificadoCheckbox = document.getElementById("marcar-modificado-checkbox");

// Obtener el ID del pedido de la URL
const urlParams = new URLSearchParams(window.location.search);
const pedidoId = urlParams.get('id');

if (!pedidoId) {
  alert("Error: No se encontró el ID del pedido.");
  window.location.href = "admin-ejecucion.html"; // Redirigir si no hay ID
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

// Función para normalizar texto
function normalizarTexto(texto) {
  if (!texto) return "";
  return texto.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase();
}

// Cargar los datos del pedido de la colección 'pedidos_ejecucion'
async function cargarPedido() {
  try {
    const docRef = doc(db, "PLACEHOLDER", pedidoId); // <-- CAMBIO CLAVE
    const docSnap = await getDoc(docRef);

    if (docSnap.exists()) {
      const pedido = docSnap.data();

      // Mostrar la información del pedido
      clienteInput.value = pedido.cliente || "Cliente no disponible";
      const tipoPedidoRadio = document.querySelector(`input[name="tipoPedido"][value="${pedido.tipoPedido}"]`);
      if (tipoPedidoRadio) tipoPedidoRadio.checked = true;

      // CAMBIO CLAVE: Cargar el estado del checkbox
      if (pedido.estado === 'Modificado') {
        marcarModificadoCheckbox.checked = true;
      }

      // Cargar productos disponibles según el cliente
      const archivo = obtenerArchivoProductos(pedido.cliente);
      await cargarProductosDisponibles(archivo);

      // Limpiar contenedor antes de agregar productos
      productosContainer.innerHTML = '';
      
      // Mostrar los productos del pedido con la nueva estructura
      pedido.productos.forEach((producto) => {
        agregarProducto(
          false, // No es manual
          producto.nombre,
          producto.cantidadOriginal,
          producto.cantidadParaElProyectado,
          producto.pesajeReal,
          producto.descripcion
        );
      });
    } else {
      alert("Error: El pedido de ejecución no existe.");
      window.location.href = "admin-ejecucion.html";
    }
  } catch (error) {
    console.error("Error al cargar el pedido de ejecución:", error);
    alert("Hubo un problema al cargar el pedido.");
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

// Agregar un producto a la lista con la nueva estructura de campos
function agregarProducto(esManual, nombre = "", cantOriginal = "", cantProyectado = "", pesoReal = "", descripcion = "") {
  const nuevoProducto = document.createElement("div");
  nuevoProducto.classList.add("producto", "producto-ejecucion"); // Nueva clase para estilos

  const camposProducto = `
    <div class="producto-campo">
      <label>Nombre del Producto:</label>
      <div class="nombre-producto-container">
        <input type="text" class="producto-nombre" placeholder="Buscar producto..." value="${nombre}" required>
        <div class="sugerencias-container"></div>
      </div>
    </div>

    <div class="producto-campo">
      <label for="cantidad-original">Cantidad Original:</label>
      <input type="number" class="producto-cantidad-original" placeholder="Cantidad Original" value="${cantOriginal}" required step="0.001" min="0">
    </div>

    <div class="producto-campo">
      <label for="cantidad-proyectado">Cantidad para Proyectado:</label>
      <input type="number" class="producto-cantidad-proyectado" placeholder="Cantidad para Proyectado" value="${cantProyectado}" required step="0.001" min="0">
    </div>

    <div class="producto-campo">
      <label for="pesaje-real">Pesaje Real:</label>
      <input type="number" class="producto-pesaje-real" placeholder="Pesaje Real" value="${pesoReal}" required step="0.001" min="0">
    </div>

    <div class="producto-campo">
      <label for="descripcion">Descripción (Opcional):</label>
      <input type="text" class="producto-descripcion" placeholder="Descripción" value="${descripcion}">
    </div>

    <button class="eliminar-producto" title="¿Eliminar este producto?">Eliminar Producto</button>
    <span class="error-message"></span>
  `;

  nuevoProducto.innerHTML = camposProducto;

  // Configurar autocompletado si no es manual
  if (!esManual) {
    const productoInput = nuevoProducto.querySelector(".producto-nombre");
    const sugerenciasContainer = nuevoProducto.querySelector(".sugerencias-container");

    productoInput.addEventListener("input", () => {
      const texto = productoInput.value.trim();
      const sugerencias = productosDisponibles.filter((p) =>
        normalizarTexto(p).includes(normalizarTexto(texto))
      );
      mostrarSugerencias(sugerencias, productoInput, sugerenciasContainer);
    });

    productoInput.addEventListener("blur", () => {
        setTimeout(() => { sugerenciasContainer.style.display = 'none'; }, 200);
    });
  }

  productosContainer.appendChild(nuevoProducto);

  // Evento para eliminar producto
  nuevoProducto.querySelector(".eliminar-producto").addEventListener("click", () => {
    const nombreActual = nuevoProducto.querySelector(".producto-nombre")?.value || "este producto";
    if (confirm(`¿Deseas eliminar "${nombreActual}"?`)) {
      productosContainer.removeChild(nuevoProducto);
    }
  });
}

// Mostrar sugerencias de productos
function mostrarSugerencias(sugerencias, productoInput, sugerenciasContainer) {
    sugerenciasContainer.innerHTML = "";
    if (sugerencias.length > 0 && productoInput.value.trim() !== "") {
        sugerenciasContainer.style.display = "block";
        sugerencias.forEach((sugerencia) => {
            const div = document.createElement("div");
            div.textContent = sugerencia;
            div.addEventListener("click", () => {
                productoInput.value = sugerencia;
                sugerenciasContainer.style.display = "none";
            });
            sugerenciasContainer.appendChild(div);
        });
    } else {
        sugerenciasContainer.style.display = "none";
    }
}

// Guardar los cambios del pedido de ejecución
async function guardarCambios() {
  if (!validarFormulario()) return;

  const productosActualizados = [];

  document.querySelectorAll(".producto").forEach((productoDiv) => {
    const nombre = productoDiv.querySelector(".producto-nombre").value;
    const cantidadOriginal = Number(productoDiv.querySelector(".producto-cantidad-original").value);
    const cantidadParaElProyectado = Number(productoDiv.querySelector(".producto-cantidad-proyectado").value);
    const pesajeReal = Number(productoDiv.querySelector(".producto-pesaje-real").value);
    const descripcion = productoDiv.querySelector(".producto-descripcion").value;

    productosActualizados.push({
      nombre,
      descripcion,
      cantidadOriginal,
      cantidadParaElProyectado,
      pesajeReal,
    });
  });

  // CAMBIO CLAVE: Determinar el nuevo estado
  const nuevoEstado = marcarModificadoCheckbox.checked ? 'Modificado' : 'Pendiente';

  try {
    // Creamos un objeto con los datos a actualizar
    const datosParaActualizar = {
      productos: productosActualizados,
      estado: nuevoEstado // <-- Añadimos el estado al objeto de actualización
    };

    // Actualizamos el documento en Firebase
    await updateDoc(doc(db, "PLACEHOLDER", pedidoId), datosParaActualizar);

    modal.style.display = "flex";
  } catch (error) {
    console.error("Error al guardar el pedido de ejecución:", error);
    alert("Hubo un problema al guardar los cambios.");
  }
}

// Validar el formulario
function validarFormulario() {
  let valido = true;
  document.querySelectorAll(".producto").forEach((productoDiv) => {
      const nombre = productoDiv.querySelector(".producto-nombre").value.trim();
      if (!nombre) {
          valido = false;
          productoDiv.querySelector('.error-message').textContent = 'El nombre del producto es obligatorio.';
      } else {
          productoDiv.querySelector('.error-message').textContent = '';
      }
  });
  if (!valido) alert('Hay productos sin nombre. Por favor, revísalos.');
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
    // Para agregar manual, simplemente dejamos los campos vacíos
    agregarProducto(false); 
  });

  guardarCambiosBtn.addEventListener("click", guardarCambios);

  volverAlPanelBtn.addEventListener("click", () => {
    window.location.href = "admin-ejecucion.html";
  });
});