import axios from 'axios';

const api = axios.create({
  baseURL: import.meta.env.VITE_API_URL || 'http://localhost:8000/api',
  timeout: 45000,
  headers: {
    'Content-Type': 'application/json',
  },
});

export const getErrorMessage = (
  err,
  fallback = 'Request failed. Please ensure the backend server is running.'
) => {
  return err?.response?.data?.detail || err?.response?.data?.error || err?.message || fallback;
};

export const getHealth = async () => {
  const response = await api.get('/health');
  return response.data;
};

export const getModelInfo = async () => {
  const response = await api.get('/model_info');
  return response.data;
};

export const getWeather = async (location, crop) => {
  const response = await api.get('/weather', { params: { location, crop } });
  return response.data;
};

export const suggestCrops = async (location) => {
  const response = await api.get('/suggest_crops', { params: { location } });
  return response.data;
};

export const getDashboardSummary = async (location, crop) => {
  const response = await api.get('/dashboard_summary', { params: { location, crop } });
  return response.data;
};

export const getSchemes = async () => {
  const response = await api.get('/schemes');
  return response.data;
};

export const predictPrice = async (data) => {
  const response = await api.post('/predict_price', data);
  return response.data;
};

export const getChatLanguages = async () => {
  const response = await api.get('/chat/languages');
  return response.data;
};

export const sendChatMessage = async (payload) => {
  const response = await api.post('/chat', payload);
  return response.data;
};

export default api;
