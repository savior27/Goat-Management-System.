export type InbreedingRiskLevel = 'NONE' | 'MODERATE' | 'HIGH' | 'CRITICAL';

export type KinshipRelationCode =
  | 'SELF_MATING'
  | 'FATHER_DAUGHTER'
  | 'MOTHER_SON'
  | 'FULL_SIBLINGS'
  | 'HALF_SIBLINGS'
  | 'GRANDPARENT_GRANDCHILD'
  | 'AVUNCULAR'
  | 'FIRST_COUSINS'
  | 'SHARED_ANCESTOR';

export interface PedigreeNode {
  id: string;
  tagNumber: string;
  name: string | null;
  sex: 'FEMALE' | 'MALE' | 'CASTRATED' | 'UNKNOWN';
  motherId: string | null;
  fatherId: string | null;
}

export interface KinshipWarning {
  code: KinshipRelationCode;
  severity: Exclude<InbreedingRiskLevel, 'NONE'>;
  title: string;
  message: string;
  sharedAncestorIds: string[];
  sharedAncestorTags: string[];
}

export interface BreedingSafetyResult {
  safe: boolean;
  riskLevel: InbreedingRiskLevel;
  inbreedingCoefficientPct: number;
  relationshipCoefficientPct: number;
  warnings: KinshipWarning[];
  sharedAncestors: Array<{
    id: string;
    tagNumber: string;
    name: string | null;
    doeDistance: number;
    sireDistance: number;
  }>;
}

interface AncestorPath {
  ancestorId: string;
  distance: number;
  visited: Set<string>;
}

function collectAncestorPaths(
  startId: string,
  nodeMap: Map<string, PedigreeNode>,
  maxDepth = 4
): AncestorPath[] {
  const results: AncestorPath[] = [
    { ancestorId: startId, distance: 0, visited: new Set([startId]) },
  ];
  const queue: AncestorPath[] = [...results];

  while (queue.length > 0) {
    const current = queue.shift()!;
    if (current.distance >= maxDepth) continue;

    const node = nodeMap.get(current.ancestorId);
    if (!node) continue;

    const parents = [node.motherId, node.fatherId].filter(
      (id): id is string => typeof id === 'string' && id.length > 0 && nodeMap.has(id)
    );

    for (const parentId of parents) {
      if (current.visited.has(parentId)) continue;
      const nextVisited = new Set(current.visited);
      nextVisited.add(parentId);
      const nextPath: AncestorPath = {
        ancestorId: parentId,
        distance: current.distance + 1,
        visited: nextVisited,
      };
      results.push(nextPath);
      queue.push(nextPath);
    }
  }

  return results;
}

function formatGoatLabel(node: PedigreeNode): string {
  return node.name ? `${node.tagNumber} (${node.name})` : node.tagNumber;
}

function rankRisk(level: InbreedingRiskLevel): number {
  switch (level) {
    case 'CRITICAL':
      return 3;
    case 'HIGH':
      return 2;
    case 'MODERATE':
      return 1;
    default:
      return 0;
  }
}

/**
 * Evaluates biological kinship & inbreeding risk between a doe and sire.
 * Uses only biological parents (motherId, fatherId); fosterMotherId is intentionally excluded.
 */
export function evaluateBreedingSafety(
  doeId: string,
  sireId: string,
  nodes: PedigreeNode[]
): BreedingSafetyResult {
  const nodeMap = new Map(nodes.map((n) => [n.id, n]));
  const doe = nodeMap.get(doeId);
  const sire = nodeMap.get(sireId);

  if (!doe || !sire) {
    return {
      safe: true,
      riskLevel: 'NONE',
      inbreedingCoefficientPct: 0,
      relationshipCoefficientPct: 0,
      warnings: [],
      sharedAncestors: [],
    };
  }

  const warnings: KinshipWarning[] = [];
  const addedCodes = new Set<string>();
  const addWarning = (w: KinshipWarning) => {
    const key = `${w.code}:${w.sharedAncestorIds.join(',')}`;
    if (addedCodes.has(key)) return;
    addedCodes.add(key);
    warnings.push(w);
  };

  if (doe.id === sire.id) {
    addWarning({
      code: 'SELF_MATING',
      severity: 'CRITICAL',
      title: 'Same Goat Selected',
      message: `${formatGoatLabel(doe)} cannot be mated with itself.`,
      sharedAncestorIds: [doe.id],
      sharedAncestorTags: [doe.tagNumber],
    });
  }

  // Direct biological parent-offspring checks
  if (doe.fatherId && doe.fatherId === sire.id) {
    addWarning({
      code: 'FATHER_DAUGHTER',
      severity: 'CRITICAL',
      title: 'Father – Daughter Mating (Critical Inbreeding)',
      message: `${formatGoatLabel(sire)} is the biological father of ${formatGoatLabel(doe)}.`,
      sharedAncestorIds: [sire.id],
      sharedAncestorTags: [sire.tagNumber],
    });
  }

  if (sire.motherId && sire.motherId === doe.id) {
    addWarning({
      code: 'MOTHER_SON',
      severity: 'CRITICAL',
      title: 'Mother – Son Mating (Critical Inbreeding)',
      message: `${formatGoatLabel(sire)} is the biological son of ${formatGoatLabel(doe)}.`,
      sharedAncestorIds: [doe.id],
      sharedAncestorTags: [doe.tagNumber],
    });
  }

  // Full & half sibling checks
  const shareMother = Boolean(
    doe.motherId && sire.motherId && doe.motherId === sire.motherId
  );
  const shareFather = Boolean(
    doe.fatherId && sire.fatherId && doe.fatherId === sire.fatherId
  );

  if (shareMother && shareFather) {
    const mother = nodeMap.get(doe.motherId!);
    const father = nodeMap.get(doe.fatherId!);
    addWarning({
      code: 'FULL_SIBLINGS',
      severity: 'CRITICAL',
      title: 'Full Sibling Mating (Critical Inbreeding)',
      message: `${formatGoatLabel(doe)} and ${formatGoatLabel(sire)} share both biological parents.`,
      sharedAncestorIds: [doe.motherId!, doe.fatherId!],
      sharedAncestorTags: [
        mother?.tagNumber ?? doe.motherId!,
        father?.tagNumber ?? doe.fatherId!,
      ],
    });
  } else if (shareMother || shareFather) {
    const sharedId = shareMother ? doe.motherId! : doe.fatherId!;
    const sharedParent = nodeMap.get(sharedId);
    addWarning({
      code: 'HALF_SIBLINGS',
      severity: 'HIGH',
      title: 'Half-Sibling Mating (High Inbreeding Risk)',
      message: `${formatGoatLabel(doe)} and ${formatGoatLabel(sire)} share the same biological ${shareMother ? 'mother' : 'father'} (${sharedParent ? formatGoatLabel(sharedParent) : sharedId}).`,
      sharedAncestorIds: [sharedId],
      sharedAncestorTags: [sharedParent?.tagNumber ?? sharedId],
    });
  }

  // Multi-generation pedigree paths (Wright's numerator relationship / inbreeding)
  const doePaths = collectAncestorPaths(doe.id, nodeMap, 4);
  const sirePaths = collectAncestorPaths(sire.id, nodeMap, 4);

  let relationshipSum = 0;
  const minDistanceByAncestor = new Map<
    string,
    { doeDistance: number; sireDistance: number }
  >();

  for (const dp of doePaths) {
    for (const sp of sirePaths) {
      if (dp.ancestorId !== sp.ancestorId) continue;

      // Ensure paths only intersect at the common ancestor (vertex-disjoint except ancestorId)
      let disjoint = true;
      for (const nodeId of dp.visited) {
        if (nodeId !== dp.ancestorId && sp.visited.has(nodeId)) {
          disjoint = false;
          break;
        }
      }
      if (!disjoint) continue;

      relationshipSum += Math.pow(0.5, dp.distance + sp.distance);

      const prev = minDistanceByAncestor.get(dp.ancestorId);
      if (
        !prev ||
        dp.distance + sp.distance < prev.doeDistance + prev.sireDistance
      ) {
        minDistanceByAncestor.set(dp.ancestorId, {
          doeDistance: dp.distance,
          sireDistance: sp.distance,
        });
      }
    }
  }

  const sharedAncestors: BreedingSafetyResult['sharedAncestors'] = [];
  for (const [ancestorId, dists] of minDistanceByAncestor.entries()) {
    const node = nodeMap.get(ancestorId);
    if (!node) continue;
    sharedAncestors.push({
      id: node.id,
      tagNumber: node.tagNumber,
      name: node.name,
      doeDistance: dists.doeDistance,
      sireDistance: dists.sireDistance,
    });

    const totalHops = dists.doeDistance + dists.sireDistance;

    // Grandparent – Grandchild (distance 0 + 2 or 2 + 0)
    if (
      (dists.doeDistance === 0 && dists.sireDistance === 2) ||
      (dists.doeDistance === 2 && dists.sireDistance === 0)
    ) {
      addWarning({
        code: 'GRANDPARENT_GRANDCHILD',
        severity: 'HIGH',
        title: 'Grandparent – Grandchild Mating (High Risk)',
        message: `${formatGoatLabel(doe)} and ${formatGoatLabel(sire)} have a direct grandparent–grandchild biological relationship.`,
        sharedAncestorIds: [node.id],
        sharedAncestorTags: [node.tagNumber],
      });
    } else if (
      (dists.doeDistance === 1 && dists.sireDistance === 2) ||
      (dists.doeDistance === 2 && dists.sireDistance === 1)
    ) {
      addWarning({
        code: 'AVUNCULAR',
        severity: 'HIGH',
        title: 'Aunt/Uncle – Niece/Nephew Mating (High Risk)',
        message: `${formatGoatLabel(doe)} and ${formatGoatLabel(sire)} are closely related through ancestor ${formatGoatLabel(node)}.`,
        sharedAncestorIds: [node.id],
        sharedAncestorTags: [node.tagNumber],
      });
    } else if (dists.doeDistance === 2 && dists.sireDistance === 2) {
      addWarning({
        code: 'FIRST_COUSINS',
        severity: 'MODERATE',
        title: 'First Cousin Mating (Moderate Inbreeding Risk)',
        message: `${formatGoatLabel(doe)} and ${formatGoatLabel(sire)} share biological grandparent ${formatGoatLabel(node)}.`,
        sharedAncestorIds: [node.id],
        sharedAncestorTags: [node.tagNumber],
      });
    } else if (totalHops > 0 && totalHops <= 5 && warnings.length === 0) {
      addWarning({
        code: 'SHARED_ANCESTOR',
        severity: 'MODERATE',
        title: 'Related Bloodline Detected',
        message: `${formatGoatLabel(doe)} and ${formatGoatLabel(sire)} share recent biological ancestor ${formatGoatLabel(node)}.`,
        sharedAncestorIds: [node.id],
        sharedAncestorTags: [node.tagNumber],
      });
    }
  }

  let riskLevel: InbreedingRiskLevel = 'NONE';
  for (const w of warnings) {
    if (rankRisk(w.severity) > rankRisk(riskLevel)) {
      riskLevel = w.severity;
    }
  }

  const relationshipCoefficientPct =
    Math.round(Math.min(1, relationshipSum) * 10000) / 100;
  const inbreedingCoefficientPct =
    Math.round(Math.min(1, relationshipSum / 2) * 10000) / 100;

  return {
    safe: warnings.length === 0,
    riskLevel,
    inbreedingCoefficientPct,
    relationshipCoefficientPct,
    warnings,
    sharedAncestors: sharedAncestors.sort(
      (a, b) =>
        a.doeDistance + a.sireDistance - (b.doeDistance + b.sireDistance)
    ),
  };
}
