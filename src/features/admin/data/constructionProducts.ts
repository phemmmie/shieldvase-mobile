export interface ConstructionAvailability {
  city: string;
  brand: string;
}

export interface ConstructionProduct {
  title: string;
  category: string;
  availableIn: ConstructionAvailability[];
}

export const constructionProducts: ConstructionProduct[] = [
  // Cement Products
  {
    title: "Portland Cement",
    category: "cement",
    availableIn: [
      { city: "Lagos", brand: "Dangote Cement" },
      { city: "Abuja", brand: "BUA Cement" },
      { city: "Ibadan", brand: "Lafarge Africa" }
    ]
  },
  {
    title: "Rapid-Hardening Cement",
    category: "cement",
    availableIn: [
      { city: "Kano", brand: "NNPC" },
      { city: "Kaduna", brand: "Seplat Petroleum Development" }
    ]
  },
  {
    title: "White Cement",
    category: "cement",
    availableIn: [
      { city: "Lagos", brand: "Lafarge Africa" },
      { city: "Abuja", brand: "BUA Cement" }
    ]
  },
  {
    title: "Colored Cement",
    category: "cement",
    availableIn: [
      { city: "Ibadan", brand: "Dangote Cement" },
      { city: "Kano", brand: "NNPC" }
    ]
  },
  {
    title: "Waterproof Cement",
    category: "cement",
    availableIn: [
      { city: "Kaduna", brand: "Seplat Petroleum Development" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  },

  // Concrete Products
  {
    title: "Ready-Mix Concrete",
    category: "concrete",
    availableIn: [
      { city: "Lagos", brand: "Dangote Cement" },
      { city: "Abuja", brand: "Falcon Chemicals" }
    ]
  },
  {
    title: "Precast Concrete",
    category: "concrete",
    availableIn: [
      { city: "Ogun State", brand: "Chemical and Allied Products" },
      { city: "Porthacort", brand: "Indorama Eleme Petrochemicals" }
    ]
  },
  {
    title: "Fiber Reinforced Concrete",
    category: "concrete",
    availableIn: [
      { city: "Kano", brand: "NNPC" },
      { city: "Kaduna", brand: "Seplat Petroleum Development" }
    ]
  },
  {
    title: "Self-Consolidating Concrete",
    category: "concrete",
    availableIn: [
      { city: "Lagos", brand: "Falcon Chemicals" },
      { city: "Abuja", brand: "Dangote Cement" }
    ]
  },
  {
    title: "Lightweight Concrete",
    category: "concrete",
    availableIn: [
      { city: "Porthacort", brand: "Indorama Eleme Petrochemicals" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  },

  // Bricks Products
  {
    title: "Clay Bricks",
    category: "bricks",
    availableIn: [
      { city: "Ibadan", brand: "BUA Cement" },
      { city: "Kano", brand: "NNPC" }
    ]
  },
  {
    title: "Concrete Bricks",
    category: "bricks",
    availableIn: [
      { city: "Lagos", brand: "Dangote Cement" },
      { city: "Abuja", brand: "Falcon Chemicals" }
    ]
  },
  {
    title: "Fly Ash Bricks",
    category: "bricks",
    availableIn: [
      { city: "Kaduna", brand: "Seplat Petroleum Development" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  },
  {
    title: "Sand Lime Bricks",
    category: "bricks",
    availableIn: [
      { city: "Lagos", brand: "Falcon Chemicals" },
      { city: "Abuja", brand: "Dangote Cement" }
    ]
  },
  {
    title: "Engineering Bricks",
    category: "bricks",
    availableIn: [
      { city: "Porthacort", brand: "Indorama Eleme Petrochemicals" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  },

  // Timber Products
  {
    title: "Hardwood Timber",
    category: "timber",
    availableIn: [
      { city: "Kaduna", brand: "Seplat Petroleum Development" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  },
  {
    title: "Softwood Timber",
    category: "timber",
    availableIn: [
      { city: "Lagos", brand: "Dangote Cement" },
      { city: "Porthacort", brand: "Indorama Eleme Petrochemicals" }
    ]
  },
  {
    title: "Treated Timber",
    category: "timber",
    availableIn: [
      { city: "Kano", brand: "NNPC" },
      { city: "Kaduna", brand: "Seplat Petroleum Development" }
    ]
  },
  {
    title: "Plywood",
    category: "timber",
    availableIn: [
      { city: "Lagos", brand: "Falcon Chemicals" },
      { city: "Abuja", brand: "Dangote Cement" }
    ]
  },
  {
    title: "MDF Boards",
    category: "timber",
    availableIn: [
      { city: "Porthacort", brand: "Indorama Eleme Petrochemicals" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  },

  // Steel Structure Products
  {
    title: "Structural Steel",
    category: "steel-structures",
    availableIn: [
      { city: "Abuja", brand: "Falcon Chemicals" },
      { city: "Kano", brand: "NNPC" }
    ]
  },
  {
    title: "Reinforcing Steel (Rebar)",
    category: "steel-structures",
    availableIn: [
      { city: "Lagos", brand: "Dangote Cement" },
      { city: "Kaduna", brand: "Seplat Petroleum Development" }
    ]
  },
  {
    title: "Steel Beams",
    category: "steel-structures",
    availableIn: [
      { city: "Ogun State", brand: "Chemical and Allied Products" },
      { city: "Porthacort", brand: "Indorama Eleme Petrochemicals" }
    ]
  },
  {
    title: "Steel Columns",
    category: "steel-structures",
    availableIn: [
      { city: "Kano", brand: "NNPC" },
      { city: "Kaduna", brand: "Seplat Petroleum Development" }
    ]
  },
  {
    title: "Steel Pipes",
    category: "steel-structures",
    availableIn: [
      { city: "Lagos", brand: "Falcon Chemicals" },
      { city: "Abuja", brand: "Dangote Cement" }
    ]
  },

  // Roofing Products
  {
    title: "Metal Roofing Sheets",
    category: "roofing",
    availableIn: [
      { city: "Ibadan", brand: "BUA Cement" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  },
  {
    title: "Clay Roof Tiles",
    category: "roofing",
    availableIn: [
      { city: "Lagos", brand: "Dangote Cement" },
      { city: "Abuja", brand: "Falcon Chemicals" }
    ]
  },
  {
    title: "Asphalt Shingles",
    category: "roofing",
    availableIn: [
      { city: "Kaduna", brand: "Seplat Petroleum Development" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  },
  {
    title: "Concrete Roof Tiles",
    category: "roofing",
    availableIn: [
      { city: "Lagos", brand: "Falcon Chemicals" },
      { city: "Abuja", brand: "Dangote Cement" }
    ]
  },
   {
    title: "Fiberglass Roofing",
    category: "roofing",
    availableIn: [
      { city: "Porthacort", brand: "Indorama Eleme Petrochemicals" },
      { city: "Ogun State", brand: "Chemical and Allied Products" }
    ]
  }
];
