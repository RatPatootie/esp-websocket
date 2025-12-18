import { initializeApp } from 'firebase/app';
import { get, getDatabase, orderByChild, push, query, ref, startAt } from 'firebase/database';

// Ваші дані з Firebase Console
const firebaseConfig = {
  apiKey: "AIzaSyBdsFpjmF7CXvWzCZ808ceNhk1o6hROGiY",
  authDomain: "lab-3-bodruh.firebaseapp.com",
  databaseURL: "https://lab-3-bodruh-default-rtdb.europe-west1.firebasedatabase.app",
  projectId: "lab-3-bodruh",
  storageBucket: "lab-3-bodruh.firebasestorage.app",
  messagingSenderId: "720756867706",
  appId: "1:720756867706:web:89e0cd22bf172ac57031c3"
};

const app = initializeApp(firebaseConfig);
const database = getDatabase(app);

export { database, get, orderByChild, push, query, ref, startAt };
