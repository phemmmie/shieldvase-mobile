// Web parity: components/auth/register/registerFormData.ts — verbatim data.
export const businessCategories = [
  'Construction',
  'Polymers & Packaging',
  'Chemicals',
  'Energy & Petroleum',
  'Agriculture & Animal Feed',
  'Other',
];

export const countries = [
  'Nigeria',
  'Ghana',
  'Senegal',
  'Ivory Coast',
  'Benin',
  'Togo',
  'Burkina Faso',
  'Mali',
  'Niger',
  'Guinea',
  'Sierra Leone',
  'Liberia',
  'Gambia',
  'Guinea-Bissau',
  'Cape Verde',
  'Mauritania',
];

export const statesByCountry: Record<string, string[]> = {
  Nigeria: [
    'Abia', 'Adamawa', 'Akwa Ibom', 'Anambra', 'Bauchi', 'Bayelsa', 'Benue', 'Borno',
    'Cross River', 'Delta', 'Ebonyi', 'Edo', 'Ekiti', 'Enugu', 'FCT (Abuja)', 'Gombe',
    'Imo', 'Jigawa', 'Kaduna', 'Kano', 'Katsina', 'Kebbi', 'Kogi', 'Kwara', 'Lagos',
    'Nasarawa', 'Niger', 'Ogun', 'Ondo', 'Osun', 'Oyo', 'Plateau', 'Rivers', 'Sokoto',
    'Taraba', 'Yobe', 'Zamfara',
  ],
  Ghana: [
    'Greater Accra', 'Ashanti', 'Western', 'Eastern', 'Central', 'Northern',
    'Volta', 'Upper East', 'Upper West', 'Brong-Ahafo', 'Ahafo', 'Bono East',
    'North East', 'Savannah', 'Oti', 'Western North',
  ],
  Senegal: [
    'Dakar', 'Diourbel', 'Fatick', 'Kaffrine', 'Kaolack', 'Kédougou', 'Kolda',
    'Louga', 'Matam', 'Saint-Louis', 'Sédhiou', 'Tambacounda', 'Thiès', 'Ziguinchor',
  ],
  'Ivory Coast': [
    'Abidjan', 'Bas-Sassandra', 'Comoé', 'Denguélé', 'Gôh-Djiboua', 'Lacs',
    'Lagunes', 'Montagnes', 'Sassandra-Marahoué', 'Savanes', 'Vallée du Bandama',
    'Woroba', 'Yamoussoukro', 'Zanzan',
  ],
  Benin: [
    'Alibori', 'Atacora', 'Atlantique', 'Borgou', 'Collines', 'Couffo',
    'Donga', 'Littoral', 'Mono', 'Ouémé', 'Plateau', 'Zou',
  ],
  Togo: ['Centrale', 'Kara', 'Maritime', 'Plateaux', 'Savanes'],
  'Burkina Faso': [
    'Boucle du Mouhoun', 'Cascades', 'Centre', 'Centre-Est', 'Centre-Nord',
    'Centre-Ouest', 'Centre-Sud', 'Est', 'Hauts-Bassins', 'Nord', 'Plateau-Central',
    'Sahel', 'Sud-Ouest',
  ],
  Mali: [
    'Bamako', 'Gao', 'Kayes', 'Kidal', 'Koulikoro', 'Mopti', 'Ségou',
    'Sikasso', 'Tombouctou', 'Ménaka', 'Taoudénit',
  ],
  Niger: ['Agadez', 'Diffa', 'Dosso', 'Maradi', 'Niamey', 'Tahoua', 'Tillabéri', 'Zinder'],
  Guinea: ['Boké', 'Conakry', 'Faranah', 'Kankan', 'Kindia', 'Labé', 'Mamou', 'Nzérékoré'],
  'Sierra Leone': ['Eastern', 'Northern', 'North West', 'Southern', 'Western Area'],
  Liberia: [
    'Bomi', 'Bong', 'Gbarpolu', 'Grand Bassa', 'Grand Cape Mount', 'Grand Gedeh',
    'Grand Kru', 'Lofa', 'Margibi', 'Maryland', 'Montserrado', 'Nimba',
    'River Cess', 'River Gee', 'Sinoe',
  ],
  Gambia: ['Banjul', 'Central River', 'Lower River', 'North Bank', 'Upper River', 'West Coast'],
  'Guinea-Bissau': [
    'Bafatá', 'Biombo', 'Bissau', 'Bolama', 'Cacheu', 'Gabú', 'Oio', 'Quinara', 'Tombali',
  ],
  'Cape Verde': [
    'Barlavento', 'Sotavento', 'Praia', 'Mindelo', 'Santa Catarina', 'Santa Cruz',
    'São Vicente', 'Sal', 'Boa Vista',
  ],
  Mauritania: [
    'Adrar', 'Assaba', 'Brakna', 'Dakhlet Nouadhibou', 'Gorgol', 'Guidimaka',
    'Hodh Ech Chargui', 'Hodh El Gharbi', 'Inchiri', 'Nouakchott', 'Tagant',
    'Tiris Zemmour', 'Trarza',
  ],
};

export const getStatesByCountry = (country: string): string[] => {
  const normalizedCountry = country.charAt(0).toUpperCase() + country.slice(1).toLowerCase();
  return statesByCountry[normalizedCountry] || statesByCountry[country] || [];
};

// Web parity: register/FormValidation.ts — identical rules & messages.
export const validatePassword = (
  password: string,
): { isValid: boolean; message?: string } => {
  const requirements = [
    { test: password.length >= 8, message: 'Password must be at least 8 characters long' },
    { test: /[a-z]/.test(password), message: 'Password must contain at least one lowercase letter' },
    { test: /[A-Z]/.test(password), message: 'Password must contain at least one uppercase letter' },
    { test: /[0-9]/.test(password), message: 'Password must contain at least one number' },
    { test: /[^A-Za-z0-9]/.test(password), message: 'Password must contain at least one special character' },
  ];
  const failed = requirements.find((r) => !r.test);
  if (failed) return { isValid: false, message: failed.message };
  return { isValid: true };
};

export interface RegisterFormData {
  name: string;
  email: string;
  password: string;
  confirmPassword: string;
  businessName: string;
  country: string;
  state: string;
  industry: string;
  contactPhone: string;
  latitude: string;
  longitude: string;
}

export const validateRegisterForm = (
  formData: RegisterFormData,
  userType: 'sme' | 'vendor' | null,
): Record<string, string> => {
  const errors: Record<string, string> = {};
  if (!formData.name.trim()) errors.name = 'Full name is required';
  if (!formData.email.trim()) errors.email = 'Email is required';
  else if (!/\S+@\S+\.\S+/.test(formData.email)) errors.email = 'Please enter a valid email address';
  if (formData.contactPhone.trim() && !/^[\d\s\-+()]+$/.test(formData.contactPhone))
    errors.contactPhone = 'Please enter a valid phone number';
  if (!formData.password) errors.password = 'Password is required';
  else {
    const v = validatePassword(formData.password);
    if (!v.isValid) errors.password = v.message || 'Invalid password';
  }
  if (formData.password !== formData.confirmPassword)
    errors.confirmPassword = 'Passwords do not match';
  if (userType === 'vendor' && !formData.businessName.trim())
    errors.businessName = 'Business name is required';
  if (userType === 'vendor' && !formData.industry) errors.industry = 'Please select your industry';
  if (!formData.country) errors.country = 'Please select your country';
  if (!formData.state.trim()) errors.state = 'State is required';
  return errors;
};

// Web parity: PasswordStrength.tsx — same scoring/labels.
export const passwordStrength = (password: string) => {
  let score = 0;
  if (password.length >= 8) score += 1;
  if (password.length >= 12) score += 1;
  if (/[a-z]/.test(password)) score += 1;
  if (/[A-Z]/.test(password)) score += 1;
  if (/[0-9]/.test(password)) score += 1;
  if (/[^A-Za-z0-9]/.test(password)) score += 1;
  if (score <= 2) return { score: score / 6, label: 'Weak' as const };
  if (score <= 4) return { score: score / 6, label: 'Medium' as const };
  return { score: score / 6, label: 'Strong' as const };
};

export const passwordRequirements = (password: string) => [
  { text: 'At least 8 characters', met: password.length >= 8 },
  { text: 'One lowercase letter', met: /[a-z]/.test(password) },
  { text: 'One uppercase letter', met: /[A-Z]/.test(password) },
  { text: 'One number', met: /[0-9]/.test(password) },
  { text: 'One special character', met: /[^A-Za-z0-9]/.test(password) },
];
