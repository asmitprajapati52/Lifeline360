import { calculateHaversineKm, isValidCoords } from './geo.js';

/**
 * Returns the real database-backed average rating (0 if no reviews yet).
 * Never synthesizes fake ratings from resource counts.
 */
export function getHospitalRating(hospital) {
  const count = Number(hospital?.reviewCount || 0);
  if (count > 0 && Number.isFinite(Number(hospital?.averageRating))) {
    return Number(Number(hospital.averageRating).toFixed(1));
  }
  return 0;
}

export function getHospitalReviewCount(hospital) {
  return Number(hospital?.reviewCount || 0);
}

/**
 * Normalizes a hospital object safely without inventing dummy data.
 */
export function normalizeHospital(h) {
  const rawAvgCost = Number(h.avgCost ?? h.estimatedCost ?? 0);
  return {
    ...h,
    icuBeds: Number(h.icuBeds ?? 0),
    ventilators: Number(h.ventilators ?? 0),
    oxygenCylinders: Number(h.oxygenCylinders ?? 0),
    generalBeds: Number(h.generalBeds ?? 0),
    oxygen: Number(h.oxygen ?? 0),
    avgCost: Number.isFinite(rawAvgCost) ? rawAvgCost : 0,
    bloodGroups: Array.isArray(h.bloodGroups) ? h.bloodGroups : [],
    facilities: Array.isArray(h.facilities) ? h.facilities : [],
    averageRating: Number(h.averageRating ?? 0),
    reviewCount: Number(h.reviewCount ?? 0),
    ratingSum: Number(h.ratingSum ?? 0),
  };
}

/**
 * Filters hospitals using strict AND logic across all selected requirements
 * and simultaneous min/max budget filtering, then ranks them cleanly.
 *
 * Priority order:
 * 1. Selected medical equipment requirements (AND logic)
 * 2. Blood group & facility requirements (AND logic)
 * 3. Min / max budget range (AND logic)
 * 4. Resource availability ranking across selected (or all) equipment
 * 5. Higher real average rating from DB reviews
 */
export function filterAndRankHospitals(hospitals = [], filters = {}, userLocation = null) {
  const normalizedList = hospitals.map(normalizeHospital);

  const minBudget =
    filters.minBudget !== '' && filters.minBudget != null ? Number(filters.minBudget) : null;
  const maxBudget =
    filters.maxBudget !== '' && filters.maxBudget != null ? Number(filters.maxBudget) : null;
  const searchQuery = String(filters.search || '').trim().toLowerCase();
  const selectedFacilities = Array.isArray(filters.facilities) ? filters.facilities : [];

  // Step 1 & 2: Strict AND filtration for equipment, blood group, facilities, and budget
  const matching = normalizedList.filter((h) => {
    if (filters.excludeHospitalIds && filters.excludeHospitalIds.includes(h.id)) {
      return false;
    }

    if (searchQuery) {
      const hay = `${h.name || ''} ${h.location || ''} ${h.address || ''} ${h.category || ''}`.toLowerCase();
      if (!hay.includes(searchQuery)) return false;
    }

    // Medical Equipment Filters (Strict AND logic)
    if (filters.icuBeds && h.icuBeds <= 0) return false;
    if (filters.ventilators && h.ventilators <= 0) return false;
    if (filters.oxygenCylinders && h.oxygenCylinders <= 0) return false;
    if (filters.generalBeds && h.generalBeds <= 0) return false;
    if (filters.oxygen && h.oxygen < 50) return false;

    // Blood Group Filter
    if (filters.bloodGroup && !h.bloodGroups.includes(filters.bloodGroup)) return false;

    // Existing/Additional Facilities Filter (Strict AND logic)
    if (selectedFacilities.length > 0) {
      const hasAll = selectedFacilities.every((fac) => h.facilities.includes(fac));
      if (!hasAll) return false;
    }

    // Numeric Min/Max Budget Filter
    if (minBudget !== null && Number.isFinite(minBudget) && h.avgCost < minBudget) {
      return false;
    }
    if (maxBudget !== null && Number.isFinite(maxBudget) && h.avgCost > maxBudget) {
      return false;
    }

    // Optional Budget Tier Shortcut
    if (filters.budget && filters.budget !== 'all') {
      if (h.priceRange !== filters.budget) return false;
    }

    return true;
  });

  if (matching.length === 0) return [];

  // Determine which resources matter most for scoring
  const selectedResourceKeys = [];
  if (filters.ventilators) selectedResourceKeys.push('ventilators');
  if (filters.oxygenCylinders) selectedResourceKeys.push('oxygenCylinders');
  if (filters.icuBeds) selectedResourceKeys.push('icuBeds');
  if (filters.generalBeds) selectedResourceKeys.push('generalBeds');
  if (filters.oxygen) selectedResourceKeys.push('oxygen');

  const keysForScore =
    selectedResourceKeys.length > 0
      ? selectedResourceKeys
      : ['icuBeds', 'ventilators', 'oxygenCylinders', 'generalBeds', 'oxygen'];

  // Max values across matching set for clean [0, 1] normalization
  const maxByKey = {};
  for (const key of keysForScore) {
    maxByKey[key] = Math.max(1, ...matching.map((h) => Number(h[key] || 0)));
  }

  const enriched = matching.map((h) => {
    const resourceScore =
      keysForScore.reduce((sum, key) => sum + Number(h[key] || 0) / maxByKey[key], 0) /
      keysForScore.length;

    const avgRating = getHospitalRating(h);
    const reviewCount = getHospitalReviewCount(h);
    const ratingScore = avgRating / 5;

    // Distance from live user GPS if available, otherwise stored distance
    const computedDistance =
      isValidCoords(userLocation) && isValidCoords(h.coordinates)
        ? calculateHaversineKm(userLocation, h.coordinates)
        : Number.isFinite(Number(h.distance))
        ? Number(h.distance)
        : null;

    // Combined score balances selected resource availability and real user ratings.
    // When equipment filters are active, resource availability receives strong weight (55%)
    // while ratings contribute 45%, ensuring Scenario 1/2/3 & Section E both hold accurately.
    const combinedScore =
      selectedResourceKeys.length > 0
        ? resourceScore * 0.55 + ratingScore * 0.45
        : ratingScore * 0.65 + resourceScore * 0.35;

    return {
      ...h,
      _resourceScore: Number((resourceScore * 100).toFixed(1)),
      _ratingScore: Number((ratingScore * 100).toFixed(1)),
      _combinedScore: Number((combinedScore * 100).toFixed(1)),
      _distanceKm: computedDistance,
      _avgRating: avgRating,
      _reviewCount: reviewCount,
    };
  });

  const sortBy = filters.sortBy || 'smart';

  enriched.sort((a, b) => {
    if (sortBy === 'rating') {
      if (b._avgRating !== a._avgRating) return b._avgRating - a._avgRating;
      if (b._reviewCount !== a._reviewCount) return b._reviewCount - a._reviewCount;
      if (b._resourceScore !== a._resourceScore) return b._resourceScore - a._resourceScore;
      return (a._distanceKm ?? 9999) - (b._distanceKm ?? 9999);
    }

    if (sortBy === 'resources') {
      if (b._resourceScore !== a._resourceScore) return b._resourceScore - a._resourceScore;
      if (b._avgRating !== a._avgRating) return b._avgRating - a._avgRating;
      return (a._distanceKm ?? 9999) - (b._distanceKm ?? 9999);
    }

    if (sortBy === 'cost') {
      if (a.avgCost !== b.avgCost) return a.avgCost - b.avgCost;
      if (b._combinedScore !== a._combinedScore) return b._combinedScore - a._combinedScore;
      return (a._distanceKm ?? 9999) - (b._distanceKm ?? 9999);
    }

    if (sortBy === 'distance') {
      const distDiff = (a._distanceKm ?? 9999) - (b._distanceKm ?? 9999);
      if (distDiff !== 0) return distDiff;
      return b._combinedScore - a._combinedScore;
    }

    // Default 'smart': Combined ranking (equipment availability + real ratings)
    if (Math.abs(b._combinedScore - a._combinedScore) > 0.01) {
      return b._combinedScore - a._combinedScore;
    }
    if (b._avgRating !== a._avgRating) return b._avgRating - a._avgRating;
    if (b._resourceScore !== a._resourceScore) return b._resourceScore - a._resourceScore;
    return (a._distanceKm ?? 9999) - (b._distanceKm ?? 9999);
  });

  return enriched;
}
