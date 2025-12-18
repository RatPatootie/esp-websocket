import { database, ref, push, query, orderByChild, startAt, get } from './firebaseConfig';

export interface Reading {
  temperature: number;
  timestamp: number;
  deviceId: string;
}

// Запис даних у Firebase
export const sendReading = async (reading: Reading) => {
  const readingsRef = ref(database, 'temperature_monitoring/readings');
  await push(readingsRef, reading);
};

// Отримання даних за останню годину
export const getLastHourReadings = async (): Promise<Reading[]> => {
  const oneHourAgo = Date.now() - 3600000;
  console.log('Querying readings since:', new Date(oneHourAgo).toLocaleTimeString());

  const readingsRef = ref(database, 'temperature_monitoring/readings');
  const q = query(readingsRef, orderByChild('timestamp'), startAt(oneHourAgo));
  const snapshot = await get(q);

  if (!snapshot.exists()) {
    console.log('No readings found in the last hour');
    return [];
  }

  const data = snapshot.val();
  console.log('Snapshot raw data:', data);
  return Object.values(data) as Reading[];
};

