import * as XLSX from "https://cdn.jsdelivr.net/npm/xlsx@0.18.5/+esm";
import { auth, db } from './firebase-config.js';
import { doc, getDoc } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import { onAuthStateChanged } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";
import { signOut } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";
import { getStorage, ref, uploadBytes, getDownloadURL } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-storage.js";
import { collection, addDoc, setDoc, doc as firestoreDoc } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";

const customerNameSelect = document.getElementById("customer-name");
const sedeGroup = document.getElementById("sede-group");
const sedeSelect = document.getElementById("sede-select");

// Verificar sesión y autorización antes de mostrar el formulario
onAuthStateChanged(auth, async (user) => {
  if (!user) {
    // Si no hay usuario autenticado, redirigir a login.html
    window.location.href = "index.html";
    return;
  }

  
  const docRef = doc(db, "PLACEHOLDER", user.email);
  const docSnap = await getDoc(docRef);

  if (!docSnap.exists() || docSnap.data().habilitado !== false) {
    // Si no existe el documento o el campo habilitado no es false, redirigir a index.html
    window.location.href = "index.html";
    return;
  }

  // Si pasa la validación, cargar los clientes y sedes normalmente
  cargarClientesDesdeExcel(user.email);
});

// Modifica la función para aceptar el correo del usuario autenticado
async function cargarClientesDesdeExcel(correoUsuario) {
  const response = await fetch("clientes_sedes.xlsx");
  const arrayBuffer = await response.arrayBuffer();
  const workbook = XLSX.read(arrayBuffer, { type: "array" });
  const sheet = workbook.Sheets[workbook.SheetNames[0]];
  const data = XLSX.utils.sheet_to_json(sheet);

  // Buscar solo el cliente autenticado
  const cliente = data.find(c => c.Correo === correoUsuario);
  if (!cliente) {
    customerNameSelect.innerHTML = '<option value="">No se encontró tu usuario</option>';
    return;
  }

  // Llenar el select de nombres solo con el usuario autenticado
  customerNameSelect.innerHTML = '';
  const option = document.createElement("option");
  option.value = cliente.Correo;
  option.textContent = cliente.NombreCliente || "Sin nombre";
  customerNameSelect.appendChild(option);

  // Buscar sedes
  const sedes = [];
  for (const key in cliente) {
    if (key.startsWith("Sede") && cliente[key]) {
      sedes.push(cliente[key].trim());
    }
  }
  if (sedes.length > 1) {
    sedeGroup.style.display = "block";
    sedeSelect.innerHTML = '<option value="">Selecciona una sede</option>';
    sedes.forEach(sede => {
      const option = document.createElement("option");
      option.value = sede;
      option.textContent = sede;
      sedeSelect.appendChild(option);
    });
  } else if (sedes.length === 1) {
    // Mostrar el select con la única sede como opción seleccionada
    sedeGroup.style.display = "block";
    sedeSelect.innerHTML = "";
    const unicaSede = sedes[0];
    const option = document.createElement("option");
    option.value = unicaSede;
    option.textContent = unicaSede;
    option.selected = true;
    sedeSelect.appendChild(option);
    // Si quieres que no se pueda cambiar, puedes deshabilitar el select:
    // sedeSelect.disabled = true;
  } else {
    sedeGroup.style.display = "none";
    sedeSelect.innerHTML = "";
  }
}

const logoutBtn = document.getElementById("logout-btn");
if (logoutBtn) {
  logoutBtn.addEventListener("click", async () => {
    try {
      await signOut(auth);
      window.location.href = "index.html";
    } catch (error) {
      alert("Error al cerrar sesión. Intenta de nuevo.");
    }
  });
}

// Elementos del DOM
const fileInput = document.getElementById("file-input");
const uploadArea = document.getElementById("upload-area");
const imagePreview = document.getElementById("image-preview");
const previewContainer = document.getElementById("preview-container");
const removeBtn = document.getElementById("remove-btn");
const submitBtn = document.getElementById("submit-btn");
const uploadForm = document.getElementById("upload-form");
const statusModal = document.getElementById("status-modal");
const successMessage = document.getElementById("success-message");
const errorMessage = document.getElementById("error-message");
const closeSuccess = document.getElementById("close-success");
const closeError = document.getElementById("close-error");

let selectedFile = null;

// Drag & Drop y selección de archivo
uploadArea.addEventListener("click", () => fileInput.click());
fileInput.addEventListener("change", handleFile);
uploadArea.addEventListener("dragover", (e) => {
  e.preventDefault();
  uploadArea.classList.add("active");
});
uploadArea.addEventListener("dragleave", () => {
  uploadArea.classList.remove("active");
});
uploadArea.addEventListener("drop", (e) => {
  e.preventDefault();
  uploadArea.classList.remove("active");
  if (e.dataTransfer.files.length) {
    fileInput.files = e.dataTransfer.files;
    handleFile();
  }
});

function handleFile() {
  const file = fileInput.files[0];
  if (!file) return;
  if (!file.type.startsWith("image/") || file.size > 5 * 1024 * 1024) {
    showError("Solo se permiten imágenes JPG o PNG de hasta 5MB.");
    fileInput.value = "";
    return;
  }
  selectedFile = file;
  const reader = new FileReader();
  reader.onload = (e) => {
    imagePreview.src = e.target.result;
    previewContainer.style.display = "block";
    submitBtn.disabled = false;
  };
  reader.readAsDataURL(file);
}

removeBtn.addEventListener("click", () => {
  selectedFile = null;
  fileInput.value = "";
  previewContainer.style.display = "none";
  submitBtn.disabled = true;
});

// Enviar imagen a Firebase Storage
uploadForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!selectedFile) {
    showError("Debes seleccionar una imagen.");
    return;
  }

  // Validar que todos los campos sean obligatorios
  const customerNameOption = document.getElementById("customer-name").options[0];
  const customerName = customerNameOption ? customerNameOption.textContent : "";
  const customerEmail = customerNameOption ? customerNameOption.value : "";
  let sede = "";
  if (sedeSelect && sedeGroup.style.display !== "none") {
    sede = sedeSelect.value;
    if (!sede) {
      showError("Debes seleccionar una sede.");
      return;
    }
  }

  if (!customerName || !customerEmail) {
    showError("No se encontró tu usuario. Contacta con soporte.");
    return;
  }

  submitBtn.disabled = true;

  try {
    // Nombre de archivo único: correo + sede + timestamp
    const user = auth.currentUser;

    // Obtener fecha y hora en horario de Lima-Perú (America/Lima)
    const fecha = new Date();
    const fechaPeru = fecha.toLocaleString("sv-SE", { timeZone: "America/Lima", hour12: false }).replace(" ", "T");
    // fechaPeru será "2025-05-23T00:19:10"
    // Si quieres formato "YYYY-MM-DD HH:mm:ss":
    const fechaPeruStr = fecha.toLocaleString("sv-SE", { timeZone: "America/Lima", hour12: false }).replace("T", " ");

    // Para el ID del documento (correo + fecha y hora legible)
    const fechaId = fechaPeru.replace(/[-:T]/g, '').slice(0, 15); // "20250523001910"
    const docId = `${user.email.replace(/[@.]/g, "_")}_${fechaId}`;

    let filePath = `comprobantes/${user.email}`;
    if (sede) filePath += `_${sede}`;
    filePath += `_${fechaId}`;

    let extension = "";
    if (selectedFile.type === "image/jpeg") extension = ".jpg";
    else if (selectedFile.type === "image/png") extension = ".png";
    filePath += extension;

    const storage = getStorage();
    const storageRef = ref(storage, filePath);

    await uploadBytes(storageRef, selectedFile);
    const downloadURL = await getDownloadURL(storageRef);

    // Construir el nombre final para guardar en Firestore
    let nombreParaGuardar = customerName;
    if (sede) {
      nombreParaGuardar = `${customerName} ${sede}`;
    }

    
    await setDoc(
      firestoreDoc(db, "PLACEHOLDER", docId),
      {
        nombre: nombreParaGuardar,
        correo: user.email,
        sede: sede || "",
        imagenURL: downloadURL,
        fecha: fechaPeruStr,
        habilitado: false // o el valor que corresponda según tu lógica
      }
    );

    showSuccess();
    // Limpiar formulario y vista previa después del éxito
    selectedFile = null;
    fileInput.value = "";
    previewContainer.style.display = "none";
    submitBtn.disabled = true;
  } catch (error) {
    showError("Hubo un problema al subir tu comprobante. Por favor intenta nuevamente.");
  } finally {
    submitBtn.disabled = false;
  }
});

// Mostrar modal de éxito
function showSuccess() {
  statusModal.style.display = "flex";
  successMessage.style.display = "block";
  errorMessage.style.display = "none";
}

// Mostrar modal de error
function showError(msg) {
  statusModal.style.display = "flex";
  successMessage.style.display = "none";
  errorMessage.style.display = "block";
  document.getElementById("error-text").textContent = msg;
}

// Botón aceptar (éxito): redirige a index.html
closeSuccess.addEventListener("click", () => {
  statusModal.style.display = "none";
  window.location.href = "index.html";
});

// Botón intentar de nuevo (error): cierra modal
closeError.addEventListener("click", () => {
  statusModal.style.display = "none";
});
