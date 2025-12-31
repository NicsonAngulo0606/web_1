import { initializeApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
import { 
  getFirestore, 
  doc, 
  getDoc, 
  updateDoc 
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";
import { 
  getAuth, 
  signInWithEmailAndPassword, 
  signOut 
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";

// Configuración de Firebase
const firebaseConfig = {
  apiKey: "USER",
  authDomain: "USER",
  projectId: "USER",
  storageBucket: "USER",
  messagingSenderId: "USER",
  appId: "USER",
  measurementId: "USER"
};

// Inicializa Firebase
const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

// Exporta Firestore y autenticación para usarlos en otros archivos
export { 
  db, 
  auth, 
  doc, 
  getDoc, 
  updateDoc, 
  signInWithEmailAndPassword, 
  signOut 
};