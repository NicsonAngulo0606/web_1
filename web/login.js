import { auth, signInWithEmailAndPassword } from './firebase-config.js';
import { getFirestore, doc, getDoc } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";

const db = getFirestore(); // Obtener la instancia de Firestore

// Mostrar u ocultar la contraseña
document.getElementById("toggle-password").addEventListener("click", () => {
  const passwordInput = document.getElementById("password");
  const toggleIcon = document.getElementById("toggle-password");

  if (passwordInput.type === "password") {
    passwordInput.type = "text";
    toggleIcon.classList.remove("fa-eye");
    toggleIcon.classList.add("fa-eye-slash");
  } else {
    passwordInput.type = "password";
    toggleIcon.classList.remove("fa-eye-slash");
    toggleIcon.classList.add("fa-eye");
  }
});

// Iniciar sesión
document.getElementById("login-form").addEventListener("submit", async (e) => {
  e.preventDefault();

  const email = document.getElementById("email").value;
  const password = document.getElementById("password").value;

  try {
    // Iniciar sesión con Firebase Authentication
    const userCredential = await signInWithEmailAndPassword(auth, email, password);
    const user = userCredential.user;

    console.log("Usuario autenticado:", user);

    // Verificar si el usuario es administrador
    const adminDocRef = doc(db, "PLACEHOLDER", user.email); // Usar el correo como ID del documento
    const adminDoc = await getDoc(adminDocRef);

    if (adminDoc.exists()) {
      // El usuario es un administrador, redirigir al panel de administración
      window.location.href = "seleccion.html";
    } else {
      // El usuario no es un administrador, mostrar un mensaje de error
      document.getElementById("error-message").textContent = "No tienes permisos de administrador.";
      await auth.signOut(); // Cerrar sesión
    }
  } catch (error) {
    console.error("Error al iniciar sesión:", error);
    if (error.code === "permission-denied") {
      document.getElementById("error-message").textContent = "No tienes permisos para acceder.";
    } else {
      document.getElementById("error-message").textContent = "Correo o contraseña incorrectos.";
    }
  }
});