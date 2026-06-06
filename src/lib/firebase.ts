import { initializeApp } from "firebase/app";
import { getAuth, GoogleAuthProvider, signInWithPopup } from "firebase/auth";

const firebaseConfig = {
  apiKey: "AIzaSyC7PSsyw6L8kaXCBO5XC7VDXgsiCdM_11Y",
  authDomain: "vido-cal.firebaseapp.com",
  projectId: "vido-cal",
  storageBucket: "vido-cal.firebasestorage.app",
  messagingSenderId: "935522362384",
  appId: "1:935522362384:web:77766bda600c7487925695",
  measurementId: "G-D8JK55539E"
};

const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();

export const loginWithGoogle = async () => {
  try {
    const result = await signInWithPopup(auth, googleProvider);
    return result.user;
  } catch (error) {
    console.error("Google login error:", error);
    throw error;
  }
};
