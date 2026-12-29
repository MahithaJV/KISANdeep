const KEYS = {
  location: 'userLocation',
  crop: 'selectedCrop',
  chatLanguage: 'chatLanguage',
  includeFarmContext: 'chatIncludeFarmContext',
  chatHistory: 'smartagriChatHistory',
};

export const SUPPORTED_CROPS = ['Wheat', 'Rice', 'Corn', 'Cotton', 'Potato', 'Tomato', 'Onion'];

export const DEFAULT_LANGUAGES = [
  { code: 'en', name: 'English', native_name: 'English' },
  { code: 'hi', name: 'Hindi', native_name: 'हिन्दी' },
  { code: 'te', name: 'Telugu', native_name: 'తెలుగు' },
  { code: 'ta', name: 'Tamil', native_name: 'தமிழ்' },
  { code: 'kn', name: 'Kannada', native_name: 'ಕನ್ನಡ' },
  { code: 'ml', name: 'Malayalam', native_name: 'മലയാളം' },
  { code: 'mr', name: 'Marathi', native_name: 'मराठी' },
  { code: 'bn', name: 'Bengali', native_name: 'বাংলা' },
  { code: 'gu', name: 'Gujarati', native_name: 'ગુજરાતી' },
  { code: 'pa', name: 'Punjabi', native_name: 'ਪੰਜਾਬੀ' },
  { code: 'or', name: 'Odia', native_name: 'ଓଡ଼ିଆ' },
];

export const getFarmProfile = () => {
  const crop = localStorage.getItem(KEYS.crop) || 'Wheat';
  return {
    location: localStorage.getItem(KEYS.location) || 'Delhi',
    crop: SUPPORTED_CROPS.includes(crop) ? crop : 'Wheat',
    chatLanguage: localStorage.getItem(KEYS.chatLanguage) || 'en',
    includeFarmContext: localStorage.getItem(KEYS.includeFarmContext) !== 'false',
  };
};

export const saveFarmProfile = ({ location, crop, chatLanguage, includeFarmContext }) => {
  if (location !== undefined) localStorage.setItem(KEYS.location, location.trim() || 'Delhi');
  if (crop !== undefined) localStorage.setItem(KEYS.crop, crop);
  if (chatLanguage !== undefined) localStorage.setItem(KEYS.chatLanguage, chatLanguage);
  if (includeFarmContext !== undefined) {
    localStorage.setItem(KEYS.includeFarmContext, String(Boolean(includeFarmContext)));
  }
  window.dispatchEvent(new Event('farm-profile-updated'));
};

export const loadChatHistory = () => {
  try {
    const raw = localStorage.getItem(KEYS.chatHistory);
    const parsed = raw ? JSON.parse(raw) : [];
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
};

export const saveChatHistory = (messages) => {
  try {
    localStorage.setItem(KEYS.chatHistory, JSON.stringify(messages.slice(-50)));
  } catch {
    // Ignore storage quota issues
  }
};

export const clearChatHistory = () => {
  localStorage.removeItem(KEYS.chatHistory);
};
