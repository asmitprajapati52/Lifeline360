import { createEmergencyRequest } from './firestoreService';

export const saveEmergencyRequest = async (data) => {
  return await createEmergencyRequest(data);
};
