// Veřejná konfigurace Firebase projektu (není tajná – přístup k datům hlídají pravidla ve Firestore).
export const firebaseConfig = {
  apiKey: 'AIzaSyAzlnx3OKMurdofT3y0E92ocgW_2nEttn0',
  authDomain: 'woknroll-e600e.firebaseapp.com',
  projectId: 'woknroll-e600e',
  storageBucket: 'woknroll-e600e.firebasestorage.app',
  messagingSenderId: '478294659147',
  appId: '1:478294659147:web:631b1565975c036537bdce',
};

// Všechna zařízení sdílí jednu „domácnost“.
export const HOUSEHOLD_DOC = 'households/domov';
