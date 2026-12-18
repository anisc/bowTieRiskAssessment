/**
 * BowTieRA - Bowtie Risk Assessment Tool
 * A lightweight, BowTieXP-style bowtie diagram editor.
 * Data model + SVG rendering + properties editor.
 */

(() => {
  'use strict';

  // ------------------------------------------------------------
  // Utilities
  // ------------------------------------------------------------
  const uid = (p = 'id') => p + '_' + Math.random().toString(36).slice(2, 9) + Date.now().toString(36).slice(-4);

  const esc = (s) => String(s ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

  const clamp = (n, a, b) => Math.max(a, Math.min(b, n));

  function deepClone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function downloadBlob(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 500);
  }

  function toast(msg) {
    const el = document.getElementById('toast');
    el.textContent = msg;
    el.classList.add('show');
    clearTimeout(toast._t);
    toast._t = setTimeout(() => el.classList.remove('show'), 2200);
  }

  function wrapText(text, maxChars) {
    const words = String(text || '').trim().split(/\s+/).filter(Boolean);
    if (words.length === 0) return [''];
    const lines = [];
    let line = '';
    for (const w of words) {
      const test = line ? line + ' ' + w : w;
      if (test.length > maxChars && line) {
        lines.push(line);
        line = w;
      } else {
        line = test;
      }
    }
    if (line) lines.push(line);
    return lines;
  }

  function truncateLines(lines, maxLines) {
    if (lines.length <= maxLines) return lines;
    const out = lines.slice(0, maxLines);
    let last = out[maxLines - 1];
    if (last.length > 18) last = last.slice(0, 18).trimEnd();
    out[maxLines - 1] = last + '…';
    return out;
  }

  // ------------------------------------------------------------
  // Data model
  // ------------------------------------------------------------
  function makeBarrier(name, opts = {}) {
    return {
      id: uid('bar'),
      name: name || 'New barrier',
      description: '',
      type: opts.type || 'Active',
      controlLevel: opts.controlLevel || '',
      dependency: opts.dependency || '',
      effectiveness: opts.effectiveness || 'Effective',
      criticality: opts.criticality || 'Medium',
      responsible: '',
      status: opts.status || 'Existing',
      escalationFactors: []
    };
  }

  function makeEscalationFactor(name) {
    return {
      id: uid('esc'),
      name: name || 'New escalation factor',
      description: '',
      barriers: []
    };
  }

  function makeThreat(name) {
    return {
      id: uid('thr'),
      name: name || 'New threat',
      description: '',
      likelihood: 3,
      barriers: []
    };
  }

  function makeConsequence(name) {
    return {
      id: uid('con'),
      name: name || 'New consequence',
      description: '',
      severity: 3,
      riskCategory: 'Safety',
      barriers: []
    };
  }

  function defaultDiagram() {
    const s = {
      id: uid('dia'),
      version: 2,
      name: 'Driving a car on a busy motorway',
      layoutOverrides: {},
      hazard: markPrevalidated('hazard', {
        id: uid('haz'),
        name: 'Driving a car on a busy motorway',
        description: 'Operating a vehicle at speed in traffic, with exposure to mechanical, human, and environmental hazards that are part of normal road use.',
        eliminationNote: 'Elimination: stop driving (not feasible while transport is required).',
        substitutionNote: 'Substitution: use rail/public transport or lower-speed route where feasible.'
      }),
      topEvent: markPrevalidated('topEvent', {
        id: uid('te'),
        name: 'Loss of control of the vehicle',
        description: 'The driver is no longer able to maintain intended direction or speed, creating an immediate risk of collision.'
      }),
      threats: [
        markPrevalidated('threat', {
          id: uid('thr'),
          name: 'Tyre blow-out',
          description: 'Sudden loss of tyre pressure causing instability.',
          likelihood: 2,
          barriers: [
            markPrevalidated('preventionBarrier', { ...makeBarrier('Tyre maintenance & inspection', { type: 'Procedural', effectiveness: 'Effective', criticality: 'High', status: 'Existing', controlLevel: 'Administrative', dependency: 'Human-dependent' }), description: 'Regular tyre pressure checks and scheduled replacement.', responsible: 'Fleet / Driver' }),
            markPrevalidated('preventionBarrier', { ...makeBarrier('Tyre pressure monitoring system', { type: 'Continuous hardware', effectiveness: 'Effective', criticality: 'High', status: 'Existing', controlLevel: 'Engineering', dependency: 'Active' }), description: 'In-vehicle TPMS warns driver of low pressure.', responsible: 'Vehicle OEM' })
          ]
        }),
        markPrevalidated('threat', {
          id: uid('thr'),
          name: 'Driver distraction',
          description: 'Attention diverted from driving task (phone, infotainment, fatigue).',
          likelihood: 4,
          barriers: [
            markPrevalidated('preventionBarrier', { ...makeBarrier('Driver training & awareness', { type: 'Human', effectiveness: 'Partially effective', criticality: 'Medium', status: 'Existing', controlLevel: 'Administrative', dependency: 'Human-dependent' }), description: 'Defensive driving training and safety campaigns.', responsible: 'HSE / Driver' }),
            markPrevalidated('preventionBarrier', { ...makeBarrier('Hands-free / phone lockout', { type: 'Active hardware', effectiveness: 'Partially effective', criticality: 'Medium', status: 'Existing', controlLevel: 'Engineering', dependency: 'Active' }), description: 'Device settings reduce distraction while driving.', responsible: 'Driver' })
          ]
        }),
        markPrevalidated('threat', {
          id: uid('thr'),
          name: 'Slippery road surface',
          description: 'Reduced traction due to rain, ice, oil, or debris.',
          likelihood: 3,
          barriers: [
            markPrevalidated('preventionBarrier', { ...makeBarrier('Speed management', { type: 'Human', effectiveness: 'Partially effective', criticality: 'High', status: 'Existing', controlLevel: 'Administrative', dependency: 'Human-dependent' }), description: 'Driver adapts speed to conditions.', responsible: 'Driver' }),
            markPrevalidated('preventionBarrier', { ...makeBarrier('ABS / ESC system', { type: 'Continuous hardware', effectiveness: 'Effective', criticality: 'Critical', status: 'Existing', controlLevel: 'Engineering', dependency: 'Active' }), description: 'Vehicle stability systems help maintain control.', responsible: 'Vehicle OEM' })
          ]
        })
      ],
      consequences: [
        markPrevalidated('consequence', {
          id: uid('con'),
          name: 'Collision with other vehicle',
          description: 'Impact with another vehicle resulting in damage and injury.',
          severity: 5,
          riskCategory: 'Safety',
          barriers: [
            markPrevalidated('mitigationBarrier', { ...makeBarrier('Seatbelts & airbags', { type: 'Passive hardware', effectiveness: 'Effective', criticality: 'Critical', status: 'Existing', controlLevel: 'Engineering', dependency: 'Passive' }), description: 'Occupant protection systems reduce injury severity.', responsible: 'Vehicle OEM' }),
            markPrevalidated('mitigationBarrier', { ...makeBarrier('Emergency response', { type: 'Active', effectiveness: 'Effective', criticality: 'High', status: 'Existing', controlLevel: 'Administrative', dependency: 'Human-dependent' }), description: 'Post-collision emergency services and eCall.', responsible: 'Emergency services' })
          ]
        }),
        markPrevalidated('consequence', {
          id: uid('con'),
          name: 'Vehicle leaves roadway',
          description: 'Car departs lane/roadway, potentially striking roadside objects.',
          severity: 4,
          riskCategory: 'Safety',
          barriers: [
            markPrevalidated('mitigationBarrier', { ...makeBarrier('Guardrails / barriers', { type: 'Passive hardware', effectiveness: 'Partially effective', criticality: 'Medium', status: 'Existing', controlLevel: 'Engineering', dependency: 'Passive' }), description: 'Roadside barriers limit impact severity.', responsible: 'Road authority' }),
            markPrevalidated('mitigationBarrier', { ...makeBarrier('Crashworthy vehicle structure', { type: 'Passive hardware', effectiveness: 'Effective', criticality: 'High', status: 'Existing', controlLevel: 'Engineering', dependency: 'Passive' }), description: 'Vehicle design absorbs impact energy.', responsible: 'Vehicle OEM' })
          ]
        })
      ]
    };

    // Example escalation factor
    const escFactor = markPrevalidated('escalationFactor', makeEscalationFactor('Poor maintenance culture'));
    escFactor.description = 'Organisational pressure or habits lead to skipped inspections.';
    escFactor.barriers.push(markPrevalidated('escalationBarrier', {
      ...makeBarrier('Maintenance audit programme', { type: 'Procedural', effectiveness: 'Effective', criticality: 'Medium', status: 'Existing', controlLevel: 'Administrative', dependency: 'Human-dependent' }),
      description: 'Periodic audits verify maintenance compliance.',
      responsible: 'Fleet manager'
    }));
    s.threats[0].barriers[0].escalationFactors.push(escFactor);

    return s;
  }

  function makeExampleDiagram(groupId, hazard, topEventName, topEventDesc, threats, consequences) {
    return {
      id: uid('dia'),
      version: 3,
      groupId: groupId || null,
      name: topEventName,
      layoutOverrides: {},
      hazard: markPrevalidated('hazard', {
        id: uid('haz'),
        name: hazard.name,
        description: hazard.description || '',
        eliminationNote: hazard.eliminationNote || '',
        substitutionNote: hazard.substitutionNote || ''
      }),
      topEvent: markPrevalidated('topEvent', {
        id: uid('te'),
        name: topEventName,
        description: topEventDesc || ''
      }),
      threats: (threats || []).map(t => markPrevalidated('threat', {
        id: uid('thr'),
        name: typeof t === 'string' ? t : t.name,
        description: (typeof t === 'string' ? '' : (t.description || '')),
        likelihood: (typeof t === 'string' ? 3 : (t.likelihood || 3)),
        barriers: []
      })),
      consequences: (consequences || []).map(c => markPrevalidated('consequence', {
        id: uid('con'),
        name: typeof c === 'string' ? c : c.name,
        description: (typeof c === 'string' ? '' : (c.description || '')),
        severity: (typeof c === 'string' ? 3 : (c.severity || 3)),
        riskCategory: (typeof c === 'string' ? 'Safety' : (c.riskCategory || 'Safety')),
        barriers: []
      }))
    };
  }

  function buildExampleGroups() {
    const groups = [];
    const diagrams = [];

    function addGroup(name, hazard, topEvents) {
      const g = normalizeHazardGroup({
        id: uid('grp'),
        name,
        hazard: { name: hazard.name, description: hazard.description || '', eliminationNote: hazard.eliminationNote || '', substitutionNote: hazard.substitutionNote || '' }
      });
      groups.push(g);
      for (const te of topEvents) {
        diagrams.push(makeExampleDiagram(g.id, g.hazard, te.topEvent, te.topEventDesc || '', te.threats || [], te.consequences || []));
      }
    }

    addGroup('Vehicle operation on the ramp', {
      name: 'Vehicle operation on the ramp',
      description: 'Operating vehicles and ground service equipment on the airport ramp/apron near aircraft, people, and controlled areas.'
    }, [
      { topEvent: 'Loss of control of the vehicle', threats: ['Brake failure', 'Icy surface', 'Driver fatigue'], consequences: ['Collision', 'Injury'] },
      { topEvent: 'Vehicle strikes aircraft', threats: ['Poor visibility', 'Misjudged clearance', 'Distraction'], consequences: ['Aircraft damage', 'Delay'] },
      { topEvent: 'Vehicle strikes person', threats: ['Pedestrian in vehicle path', 'Blind spot', 'Unmarked walkway'], consequences: ['Injury', 'Fatality'] },
      { topEvent: 'Vehicle enters runway or taxiway without clearance', threats: ['Miscommunication', 'Unclear markings', 'Unfamiliar driver'], consequences: ['Runway collision', 'Operational disruption'] }
    ]);

    addGroup('Lithium battery', {
      name: 'Lithium battery handling and transport',
      description: 'Handling, storage, charging, or transport of lithium batteries and battery-powered devices.'
    }, [
      { topEvent: 'Thermal runaway', threats: ['Damaged cell', 'Overcharging', 'Short circuit'], consequences: ['Fire', 'Smoke'] },
      { topEvent: 'Electrolyte leak', threats: ['Crushed battery', 'Manufacturing defect'], consequences: ['Chemical exposure', 'Contamination'] },
      { topEvent: 'Undeclared shipment', threats: ['Passenger does not declare', 'Mislabelled cargo'], consequences: ['Regulatory breach', 'Unmanaged fire risk'] }
    ]);

    addGroup('Aircraft operations', {
      name: 'Aircraft operations',
      description: 'Aircraft operation in flight and on the ground, including approach, landing, taxi, and departure.'
    }, [
      { topEvent: 'Loss of control in flight', threats: ['Stall', 'Icing', 'Pilot incapacitation'], consequences: ['Crash', 'Fatality'] },
      { topEvent: 'Runway excursion', threats: ['Wet runway', 'Unstable approach', 'Brake failure'], consequences: ['Aircraft damage', 'Injury'] },
      { topEvent: 'Runway incursion', threats: ['Miscommunication', 'Wrong turn', 'Vehicle on runway'], consequences: ['Runway collision'] },
      { topEvent: 'Fuel starvation', threats: ['Miscalculation', 'Fuel leak'], consequences: ['Engine failure', 'Forced landing'] }
    ]);

    addGroup('Working at height', {
      name: 'Working at height',
      description: 'Work performed at height where a person or object could fall and cause harm.'
    }, [
      { topEvent: 'Fall from height', threats: ['Missing guardrail', 'Slippery surface', 'Unsecured ladder'], consequences: ['Fracture', 'Fatality'] },
      { topEvent: 'Dropped object', threats: ['Unsecured tool', 'No toe board'], consequences: ['Injury to person below', 'Equipment damage'] }
    ]);

    return { groups, diagrams };
  }

  function defaultProject() {
    const d = defaultDiagram();
    const ex = buildExampleGroups();
    return {
      version: 3,
      name: 'Bowtie Project',
      hazardGroups: ex.groups,
      diagrams: [d, ...ex.diagrams],
      activeDiagramId: d.id
    };
  }

  // ------------------------------------------------------------
  // State
  // ------------------------------------------------------------
  let project = null;
  let state = null;
  let selection = null;
  let zoom = 1;
  let activePropTab = 'properties';
  let viewMode = 'bowtie';
  let filterBarrier = 'all';
  let showEscalations = true;
  let showBarrierLabels = true;
  let isDragging = false;
  let drag = null;
  let suppressClick = false;

  const BARRIER_TYPES = [
    'Active',
    'Active hardware',
    'Active hardware + human',
    'Active human',
    'Continuous hardware',
    'Passive hardware',
    'Procedural',
    'Human'
  ];

  const EFFECTIVENESS = [
    'Effective',
    'Partially effective',
    'Ineffective',
    'Not assessed'
  ];

  const CRITICALITY = ['Low', 'Medium', 'High', 'Critical'];
  const STATUS = ['Existing', 'Planned', 'Missing', 'Under review'];

  // Hierarchy of Controls (safety mitigation hierarchy)
  const CONTROL_LEVELS = [
    { value: 'Elimination', label: 'Elimination', rank: 1, note: 'Remove the hazard or energy source.' },
    { value: 'Substitution', label: 'Substitution', rank: 2, note: 'Replace with something less hazardous.' },
    { value: 'Engineering', label: 'Engineering', rank: 3, note: 'Isolate people from the hazard by design.' },
    { value: 'Administrative', label: 'Administrative', rank: 4, note: 'Procedures, training, signs, scheduling.' },
    { value: 'PPE', label: 'PPE', rank: 5, note: 'Personal protective equipment (last line).' }
  ];
  const CONTROL_DEPENDENCIES = ['Passive', 'Active', 'Human-dependent'];

  function controlLevelRank(level) {
    return CONTROL_LEVELS.find(c => c.value === level)?.rank || 99;
  }
  function isWeakControlLevel(level) {
    return level === 'Administrative' || level === 'PPE';
  }
  function barrierCoverageWeakness(barriers) {
    const active = (barriers || []).filter(b => b && b.status !== 'Missing');
    if (active.length === 0) return { weak: true, reason: 'No active barriers.' };
    const assessed = active.filter(b => isWeakControlLevel(b.controlLevel) || (b.controlLevel && !isWeakControlLevel(b.controlLevel)));
    const strong = active.some(b => b.controlLevel && !isWeakControlLevel(b.controlLevel));
    const allWeak = active.every(b => isWeakControlLevel(b.controlLevel) || !b.controlLevel);
    // If any control level is set, use it; if none set, fall back to type heuristic
    const anyLevelSet = active.some(b => !!b.controlLevel);
    if (anyLevelSet) {
      if (!strong) return { weak: true, reason: 'Only Administrative/PPE (or unclassified) barriers.' };
      return { weak: false, reason: '' };
    }
    // fallback heuristic from type
    const hasStrongType = active.some(b => /hardware|engineer|continuous|passive hardware/i.test(String(b.type||'')));
    if (!hasStrongType) return { weak: true, reason: 'Only procedural/human barriers (control level not set).' };
    return { weak: false, reason: '' };
  }
  function barrierDependency(b) {
    // "Type" = Passive / Active / Human-dependent. Use explicit dependency, else derive from type.
    if (b && b.dependency) return b.dependency;
    const t = String((b && b.type) || '').toLowerCase();
    if (/passive/.test(t)) return 'Passive';
    if (/human/.test(t) && !/hardware/.test(t)) return 'Human-dependent';
    if (/procedural/.test(t)) return 'Human-dependent';
    if (/active|hardware|continuous|engineer|technical/.test(t)) return 'Active';
    return '';
  }

  // ARMS Updated 5x5 (V2.6) — from Proposed Matrices.xlsx
  // Columns: probability 1..5; Rows: severity 5..1 (Catastrophic -> Negligible)
  const ARMS_MATRIX = {
    5: [{ level: 'Medium', score: 66 }, { level: 'High', score: 316 }, { level: 'High', score: 788 }, { level: 'Very High', score: 1510 }, { level: 'Very High', score: 2500 }],
    4: [{ level: 'Low', score: 34 }, { level: 'Medium', score: 159 }, { level: 'High', score: 398 }, { level: 'High', score: 761 }, { level: 'Very High', score: 1260 }],
    3: [{ level: 'Low', score: 14 }, { level: 'Medium', score: 66 }, { level: 'Medium', score: 165 }, { level: 'High', score: 315 }, { level: 'High', score: 521 }],
    2: [{ level: 'Low', score: 4 }, { level: 'Low', score: 19 }, { level: 'Low', score: 48 }, { level: 'Medium', score: 91 }, { level: 'Medium', score: 151 }],
    1: [{ level: 'Low', score: 1 }, { level: 'Low', score: 3 }, { level: 'Low', score: 6 }, { level: 'Low', score: 11 }, { level: 'Low', score: 18 }]
  };

  const ARMS_SEVERITY = {
    5: { name: 'Catastrophic', desc: 'Catastrophic event / Hull loss / Loss of life. Long term brand impact; network-wide shutdown; prosecution; catastrophic release; complete facility loss.' },
    4: { name: 'Major', desc: 'A large reduction in safety margins; substantial damage requiring OEM support; loss of body part or permanent impairment. Temporary national media; multiple cancellations; enforcement action.' },
    3: { name: 'Moderate', desc: 'Significant reduction in safety margins; out-of-limits damage; injury requiring hospitalization. Local media; flight cancellation; external investigation or fine.' },
    2: { name: 'Minor', desc: 'Operating limitation or nuisance; within-limits damage; medical treatment. Some guests impacted; delay > 3 hours; no regulatory action.' },
    1: { name: 'Negligible', desc: 'Routine threat/hazard with little or no effect; cosmetic/no damage; first aid/no injury. Delay < 3 hours; company non-compliance; cosmetic damage.' }
  };

  const ARMS_PROBABILITY = {
    1: { name: 'Extremely Improbable', pct: '0–5%', desc: 'Barriers are highly effective, independent and redundant. Failure only conceivable under extraordinary, compounding conditions.' },
    2: { name: 'Improbable', pct: '5–15%', desc: 'Barriers are strong and reliable. Failure could occur in rare, abnormal conditions.' },
    3: { name: 'Remote', pct: '15–30%', desc: 'Barriers are only partially effective. Failure could occur under foreseeable but unusual conditions.' },
    4: { name: 'Probable', pct: '30–50%', desc: 'Barriers are weak, unreliable or easily circumvented. Failure could occur under routine or expected conditions.' },
    5: { name: 'Extremely Probable', pct: '>50%', desc: 'Barriers are ineffective or absent. Failure is expected under normal conditions.' }
  };

  const TOLERABILITY = {
    Low: { tolerability: 'Acceptable', investigation: 'No investigation required', output: 'No CAP required', riskAcceptance: 'Delegated to PMSMS', riskManagement: 'Trending data at departmental meeting(s)' },
    Medium: { tolerability: 'Tolerable', investigation: 'Abbreviated investigation', output: 'Statistical trending or corrective actions required', riskAcceptance: 'Delegated to PMSMS', riskManagement: 'Trending data at departmental meeting(s)' },
    High: { tolerability: 'Intolerable', investigation: 'Full investigation', output: 'Corrective actions required', riskAcceptance: 'Certificate Manager', riskManagement: 'Safety Management Committee' },
    'Very High': { tolerability: 'Intolerable', investigation: 'Full investigation', output: 'Mandatory immediate containment and corrective action required', riskAcceptance: 'Certificate Manager', riskManagement: 'Direct briefing with the accountable executive; Safety Management Committee' }
  };

  // Definitions + examples used in hover tooltips
  const DEFINITIONS = {
    hazard: {
      title: 'Hazard',
      def: 'A source or condition with the potential to cause harm — often inherent to normal operations.',
      example: 'General: operating a vehicle, storing fuel, or handling cargo. ISIT example: an aircraft operating in busy airspace, or fuel being loaded during turnaround.'
    },
    topEvent: {
      title: 'Top Event',
      def: 'The moment control of the hazard is lost. It is an unsafe state, not yet the final accident or outcome.',
      example: 'General: loss of control, uncontrolled release, or loss of separation. ISIT example: runway incursion or loss of control of the aircraft.'
    },
    threat: {
      title: 'Threat',
      def: 'A direct cause or condition that can lead to the top event if not controlled.',
      example: 'General: a procedural deviation, maintenance error, or adverse condition. ISIT example: low visibility or a bird strike.'
    },
    preventionBarrier: {
      title: 'Prevention Barrier',
      def: 'A control on the left side of the bowtie that prevents a threat from reaching the top event, or reduces the likelihood of the top event occurring.',
      example: 'General: procedures, training, inspections, or engineered safeguards. ISIT example: SOPs, maintenance inspections, or ATC separation.'
    },
    mitigationBarrier: {
      title: 'Mitigation Barrier',
      def: 'A control on the right side of the bowtie that reduces the severity of consequences after the top event has occurred.',
      example: 'General: emergency response, protective equipment, or recovery procedures. ISIT example: evacuation procedures or crash/fire/rescue response.'
    },
    consequence: {
      title: 'Consequence',
      def: 'The most credible undesired outcome that can occur if the top event happens and barriers fail to fully protect.',
      example: 'General: injury, damage, delay, or loss. ISIT example: runway collision, hull loss, or passenger injury.'
    },
    escalationFactor: {
      title: 'Escalation Factor',
      def: '(Also called a degradation factor or defeating factor) is a condition, defect, or error that reduces or defeats the effectiveness of a barrier — making it more likely that a threat or consequence progresses.',
      example: 'General: an environmental condition or time pressure that defeats detection or checks. ISIT example: the barrier is visual detection or equipment checks; the escalation factor is low visibility preventing detection or time pressure causing crews to skip checks.'
    },
    escalationBarrier: {
      title: 'Escalation Barrier',
      def: 'A control put in place specifically to manage an escalation factor and protect the effectiveness of a barrier.',
      example: 'General: cross-checks, lighting, checklists, or stop-work authority. ISIT example: mandatory cross-checks or enhanced lighting under low visibility/time pressure.'
    }
  };

  // ------------------------------------------------------------
  // Element Validation Rubrics (5 questions per element type)
  // ------------------------------------------------------------
  const VALIDATION_TESTS = {
    hazard: [
      {
        id: 'q1',
        text: '1. Is this a normal part of the operation/activity or an inherent source of potential harm?',
        expected: 'yes',
        failReason: 'A Hazard must represent a normal activity, operation, or energy/material source—something you would only eliminate by stopping the operation.'
      },
      {
        id: 'q2',
        text: '2. Is this a failure, defect, or the moment control is lost (rather than the normal baseline activity)?',
        expected: 'no',
        failReason: 'Failures and triggers belong as Threats; losing control belongs as the Top Event. Keep the Hazard as the normal operational context.'
      },
      {
        id: 'q3',
        text: '3. Does this describe a final injury, crash, damage, or accident outcome?',
        expected: 'no',
        failReason: 'Final undesired outcomes (collision, injury, hull loss) are Consequences, not the Hazard.'
      },
      {
        id: 'q4',
        text: '4. Is the scope specific enough to analyze in one bowtie (not a broad label like "Safety" or "Operations")?',
        expected: 'yes',
        failReason: 'Overly broad labels cannot produce actionable controls. Narrow the Hazard to a concrete activity or hazardous source.'
      },
      {
        id: 'q5',
        text: '5. Can you clearly define what maintaining control over {hazard} looks like?',
        expected: 'yes',
        failReason: 'If you cannot define normal control, rephrase the Hazard so the Top Event can clearly represent losing that control.'
      }
    ],
    topEvent: [
      {
        id: 'q1',
        text: '1. Does this describe the exact moment control over {hazard} is lost (an unsafe state)?',
        expected: 'yes',
        failReason: 'The Top Event must capture the moment control of the Hazard is released or lost (e.g. "Loss of control of the vehicle").'
      },
      {
        id: 'q2',
        text: '2. Has the final accident, injury, or irreversible damage already happened?',
        expected: 'no',
        failReason: 'If the crash, injury, or irreversible loss has already occurred, that is a Consequence—step back to the point where control was lost.'
      },
      {
        id: 'q3',
        text: '3. Is this only one specific trigger/cause (e.g., ice, fatigue, tyre defect) rather than the central loss of control?',
        expected: 'no',
        failReason: 'Individual triggers belong on the left side as Threats. The Top Event is the central unsafe state where Threats converge.'
      },
      {
        id: 'q4',
        text: '4. Does it represent ONE clear loss-of-control event tied directly to {hazard}?',
        expected: 'yes',
        failReason: 'A bowtie centers on a single Top Event for its Hazard. Split unrelated events into separate diagrams.'
      },
      {
        id: 'q5',
        text: '5. Is recovery still possible at this point if mitigation barriers succeed?',
        expected: 'yes',
        failReason: 'At the Top Event, harm is not yet inevitable—mitigation barriers on the right side should still be able to recover or reduce severity.'
      }
    ],
    threat: [
      {
        id: 'q1',
        text: '1. Is this a direct cause, condition, or failure that can lead to {topEvent}?',
        expected: 'yes',
        failReason: 'A Threat must be an initiating cause or condition capable of driving the scenario toward the Top Event.'
      },
      {
        id: 'q2',
        text: '2. Could this cause {topEvent} on its own pathway (rather than only weakening an existing barrier)?',
        expected: 'yes',
        failReason: 'Conditions that only weaken a barrier without causing the Top Event directly are Escalation Factors, not Threats.'
      },
      {
        id: 'q3',
        text: '3. Is this phrased merely as a missing barrier (e.g., "No inspection") instead of the actual cause?',
        expected: 'no',
        failReason: 'Do not write Threats as "missing barrier". State the real physical/human/environmental cause, and model the control as a Prevention Barrier.'
      },
      {
        id: 'q4',
        text: '4. Does this occur AFTER {topEvent} has already happened (post-Top Event)?',
        expected: 'no',
        failReason: 'Events after the Top Event belong on the right side (Mitigation Barriers or Consequences), not on the left as Threats.'
      },
      {
        id: 'q5',
        text: '5. Does this describe the final undesired accident, injury, or damage outcome?',
        expected: 'no',
        failReason: 'Final impacts and harm (collision, injury, damage) are Consequences, not Threats.'
      }
    ],
    preventionBarrier: [
      {
        id: 'q1',
        text: '1. Is this a concrete control (hardware, system, or defined human action) capable of stopping or interrupting the Threat?',
        expected: 'yes',
        failReason: 'A barrier must be a tangible safeguard with a clear detect–decide–act or physical blocking mechanism.'
      },
      {
        id: 'q2',
        text: '2. Does this barrier act only AFTER {topEvent} has already occurred?',
        expected: 'no',
        failReason: 'Controls that operate after the Top Event are Mitigation Barriers on the right side, not Prevention Barriers.'
      },
      {
        id: 'q3',
        text: '3. Does it directly block or reduce the likelihood of the Threat it is attached to before {topEvent}?',
        expected: 'yes',
        failReason: 'Attach the Prevention Barrier to the specific Threat pathway it genuinely interrupts.'
      },
      {
        id: 'q4',
        text: '4. Can someone inspect, test, audit, or verify whether this barrier is working?',
        expected: 'yes',
        failReason: 'Every valid barrier must be verifiable and assignable so its effectiveness can be assessed.'
      },
      {
        id: 'q5',
        text: '5. Is this just a vague wish/policy (e.g., "Be careful") or simply the opposite wording of the Threat?',
        expected: 'no',
        failReason: 'Replace vague aspirations or negated threat names with the specific mechanism or procedure that stops the Threat.'
      }
    ],
    mitigationBarrier: [
      {
        id: 'q1',
        text: '1. Does this act BEFORE {topEvent} to prevent control from being lost?',
        expected: 'no',
        failReason: 'Controls that prevent the Top Event belong on the left side as Prevention Barriers.'
      },
      {
        id: 'q2',
        text: '2. Does this barrier act AFTER {topEvent} to contain, recover from, or reduce the Consequence?',
        expected: 'yes',
        failReason: 'A Mitigation Barrier must operate post-Top Event to stop or lessen the linked Consequence.'
      },
      {
        id: 'q3',
        text: '3. Is it a concrete protective or recovery safeguard (technical, physical, or procedural)?',
        expected: 'yes',
        failReason: 'Specify an actionable safeguard (e.g., airbags, guardrails, emergency shutoff, medical response) rather than a generic goal.'
      },
      {
        id: 'q4',
        text: '4. Can this barrier\'s readiness or performance be tested, inspected, or audited?',
        expected: 'yes',
        failReason: 'If a mitigation control cannot be verified or audited, break it down into checkable safeguards.'
      },
      {
        id: 'q5',
        text: '5. Is this only post-incident reporting/investigation rather than active protection during the event?',
        expected: 'no',
        failReason: 'Post-incident logging or investigations do not reduce live Consequence severity; model an active protective/recovery control.'
      }
    ],
    consequence: [
      {
        id: 'q1',
        text: '1. Is this a credible undesired outcome (harm to Safety, Health, Environment, Asset, or Reputation) following {topEvent}?',
        expected: 'yes',
        failReason: 'A Consequence must represent realistic harm or loss that can occur after control is lost.'
      },
      {
        id: 'q2',
        text: '2. Does this happen BEFORE {topEvent} (pre-Top Event)?',
        expected: 'no',
        failReason: 'Initiating causes before loss of control are Threats; the loss of control itself is the Top Event.'
      },
      {
        id: 'q3',
        text: '3. Does this merely repeat {topEvent} or describe a failed barrier?',
        expected: 'no',
        failReason: 'State the actual resulting harm/impact rather than duplicating the Top Event or writing "barrier failed".'
      },
      {
        id: 'q4',
        text: '4. Is the outcome specific enough to assign a Severity rating (1–5) on the ARMS matrix?',
        expected: 'yes',
        failReason: 'Vague outcomes cannot be scored accurately on the 5×5 Severity scale. Specify the concrete harm.'
      },
      {
        id: 'q5',
        text: '5. Is it distinct from other Consequences so mitigation barriers can be evaluated clearly?',
        expected: 'yes',
        failReason: 'Keep Consequences distinct rather than duplicating or bundling unrelated impacts into one node.'
      }
    ],
    escalationFactor: [
      {
        id: 'q1',
        text: '1. Does this specifically degrade, defeat, or reduce the effectiveness of the parent Barrier?',
        expected: 'yes',
        failReason: 'An Escalation Factor must directly undermine a specific Barrier on the diagram.'
      },
      {
        id: 'q2',
        text: '2. Can this trigger {topEvent} directly on its own without involving the parent Barrier?',
        expected: 'no',
        failReason: 'If it can cause the Top Event independently, add it as a Threat rather than an Escalation Factor.'
      },
      {
        id: 'q3',
        text: '3. Does it name a concrete defect, human factor, operational pressure, or environmental condition?',
        expected: 'yes',
        failReason: 'Describe the specific mechanism (e.g., "Poor maintenance culture", "Sensor fouling", "Time pressure") that weakens the barrier.'
      },
      {
        id: 'q4',
        text: '4. Is this a safeguard/control rather than a vulnerability or defeating condition?',
        expected: 'no',
        failReason: 'Controls and safeguards belong as Barriers or Escalation Barriers, not Escalation Factors.'
      },
      {
        id: 'q5',
        text: '5. Is this factor significant enough to require an Escalation Barrier to keep the parent Barrier reliable?',
        expected: 'yes',
        failReason: 'Only add Escalation Factors that meaningfully threaten barrier performance and need management.'
      }
    ],
    escalationBarrier: [
      {
        id: 'q1',
        text: '1. Does this specifically control or counter the linked Escalation Factor?',
        expected: 'yes',
        failReason: 'An Escalation Barrier must target its linked Escalation Factor rather than the main Threat or Consequence.'
      },
      {
        id: 'q2',
        text: '2. Does implementing this protect or restore the effectiveness of the parent Barrier?',
        expected: 'yes',
        failReason: 'Verify that this control prevents the Escalation Factor from defeating the parent Barrier.'
      },
      {
        id: 'q3',
        text: '3. Is this a concrete, actionable control (not a vague reminder like "pay attention")?',
        expected: 'yes',
        failReason: 'Specify an actionable check, audit, backup system, or supervision rule rather than a generic reminder.'
      },
      {
        id: 'q4',
        text: '4. Can a specific role or team own and verify this Escalation Barrier?',
        expected: 'yes',
        failReason: 'Every Escalation Barrier must be assignable and verifiable.'
      },
      {
        id: 'q5',
        text: '5. Does this merely duplicate the parent Barrier or ignore the Escalation Factor?',
        expected: 'no',
        failReason: 'Do not repeat the main Barrier; define the distinct control that protects it from the Escalation Factor.'
      }
    ]
  };

  const BLOCKED_ELEMENT_NAMES = new Set([
    'new threat', 'new consequence', 'new prevention barrier', 'new mitigation barrier',
    'new escalation factor', 'new escalation barrier', 'new hazard', 'new top event',
    'hazard', 'top event', 'threat', 'consequence', 'barrier', 'prevention barrier',
    'mitigation barrier', 'escalation factor', 'escalation barrier',
    'test', 'testing', 'asdf', 'qwer', 'zxcv', 'todo', 'tbd', 'n/a', 'na',
    'none', 'nothing', 'anything', 'something', 'placeholder', 'example', 'sample',
    'xxx', 'abc', '123', '1234', 'untitled', 'unknown', 'blah', 'stuff', 'item'
  ]);

  const VAGUE_BARRIER_PHRASES = new Set([
    'be careful', 'pay attention', 'try harder', 'avoid mistakes', 'dont crash',
    "don't crash", 'no errors', 'no failures', 'safety', 'be safe', 'good luck'
  ]);

  // ------------------------------------------------------------
  // Context-aware guards
  // Umbrella aviation terms change role depending on the scenario.
  // ISIT v0.3.12: Unruly Passenger (30010000) contains causes, states,
  // controls and harms — the bare noun cannot be classified on its own.
  // ------------------------------------------------------------
  const AMBIGUOUS_TERMS = {
    'unruly passenger': {
      label: 'Unruly passenger (ISIT 30010000)',
      rephrase: {
        hazard: 'Carrying passengers onboard an aircraft (normal operation)',
        threat: 'Intoxicated passenger becomes aggressive / Service dispute / Concealed alcohol consumption',
        topEvent: 'Loss of control of passenger behaviour onboard',
        consequence: 'Physical assault / injury to crew member or another passenger'
      }
    },
    turbulence: {
      label: 'Turbulence',
      rephrase: {
        hazard: 'Operating the aircraft in an environment where turbulence can occur',
        threat: 'Severe clear-air turbulence / Unexpected severe turbulence',
        topEvent: 'Uncontrolled aircraft upset / Loss of aircraft control',
        consequence: 'Injury to unrestrained passenger or crew member'
      }
    },
    weather: {
      label: 'Weather',
      rephrase: {
        hazard: 'Flight operations in adverse weather conditions',
        threat: 'Low visibility / Icing conditions / Thunderstorm cell on approach',
        topEvent: 'Loss of separation or controlled flight path',
        consequence: 'Runway excursion / Aircraft damage'
      }
    },
    battery: {
      label: 'Battery',
      rephrase: {
        hazard: 'Transporting lithium batteries in baggage',
        threat: 'Damaged / short-circuited / overheated lithium battery',
        topEvent: 'Thermal runaway in the cabin',
        consequence: 'Cabin fire spreading / burns to passengers'
      }
    },
    fire: {
      label: 'Fire',
      rephrase: {
        hazard: 'Operating aircraft with fuel and electrical systems onboard',
        threat: 'Overheated battery / Fuel leak ignited by an ignition source',
        topEvent: 'Uncontrolled fire in the cabin',
        consequence: 'Cabin fire spreading / burn injury / hull loss'
      }
    },
    smoke: {
      label: 'Smoke',
      rephrase: {
        hazard: 'Cabin air supply and onboard equipment in normal operation',
        threat: 'Overheated equipment producing smoke',
        topEvent: 'Cabin smoke filling the flight deck',
        consequence: 'Smoke inhalation / emergency evacuation injury'
      }
    },
    fuel: {
      label: 'Fuel',
      rephrase: {
        hazard: 'Refuelling and carrying fuel as part of aircraft operation',
        threat: 'Fuel leak from a defective seal / Fuel contamination',
        topEvent: 'Uncontrolled fuel spill / fuel-fed fire starts',
        consequence: 'Fire damage to aircraft / burn injury'
      }
    },
    fatigue: {
      label: 'Fatigue',
      rephrase: {
        hazard: 'Crew rostering and duty cycles in airline operations',
        threat: 'Crew member reporting for duty fatigued / Sleep-deprived controller',
        topEvent: 'Impaired decision-making leading to loss of control',
        consequence: 'Runway incursion / collision / injury'
      }
    },
    bird: {
      label: 'Bird / bird strike',
      rephrase: {
        hazard: 'Aircraft operations in shared airspace with wildlife',
        threat: 'Bird strike during take-off or landing',
        topEvent: 'Loss of engine power after bird ingestion',
        consequence: 'Emergency landing / aircraft damage / injury'
      }
    }
  };

  const AMBIGUOUS_TERM_ALIASES = {
    'unruly passengers': 'unruly passenger',
    'passenger unruly': 'unruly passenger',
    'lithium battery': 'battery',
    'lithum battery': 'battery',
    'lithium batteries': 'battery',
    'lithum batteries': 'battery',
    'batteries': 'battery',
    'fire and smoke': 'fire',
    'smoke and fire': 'fire',
    'smoke fire': 'fire',
    'fuel leak': 'fuel',
    'bird strike': 'bird',
    'birds': 'bird',
    'severe turbulence': 'turbulence',
    'clear air turbulence': 'turbulence'
  };

  const SCOPE_STOPWORDS = new Set([
    'a', 'an', 'the', 'of', 'to', 'in', 'on', 'for', 'and', 'or', 'with', 'at',
    'by', 'from', 'is', 'was', 'were', 'be', 'this', 'that', 'during', 'after', 'before'
  ]);
  const GENERIC_TAIL_WORDS = new Set([
    'event', 'incident', 'situation', 'issue', 'problem', 'occurrence', 'risk', 'case'
  ]);

  function normalizePhrase(value) {
    return String(value || '')
      .toLowerCase()
      .replace(/[’']/g, '')
      .replace(/[^a-z0-9\s]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim();
  }

  function phraseTokens(value) {
    return normalizePhrase(value).split(' ').filter(t => t && !SCOPE_STOPWORDS.has(t));
  }

  function detectAmbiguousTerm(rawName) {
    let cleaned = normalizePhrase(rawName).replace(/\b\d+\b/g, ' ');
    cleaned = cleaned.split(' ').filter(t => t && !GENERIC_TAIL_WORDS.has(t)).join(' ');
    if (!cleaned) return null;
    if (AMBIGUOUS_TERMS[cleaned]) return cleaned;
    return AMBIGUOUS_TERM_ALIASES[cleaned] || null;
  }

  function umbrellaGuidanceHtml(kind, termKey) {
    const conf = AMBIGUOUS_TERMS[termKey];
    if (!conf) return '';
    const r = conf.rephrase;
    const recommended = kind === 'hazard' ? 'hazard'
      : kind === 'topEvent' ? 'topEvent'
      : kind === 'threat' ? 'threat'
      : kind === 'consequence' ? 'consequence'
      : null;
    const line = (key, label) => `<div class="umbrella-option${recommended === key ? ' is-recommended' : ''}"><strong>${label}:</strong> ${esc(r[key])}</div>`;
    return [
      line('hazard', 'Hazard (normal activity)'),
      line('threat', 'Threat (specific trigger/act)'),
      line('topEvent', 'Top Event (loss of control)'),
      line('consequence', 'Consequence (final harm)')
    ].join('') + (recommended
      ? `<div class="umbrella-note">You are validating a <strong>${esc(labelForKind(kind))}</strong> — use the highlighted phrasing.</div>`
      : `<div class="umbrella-note">Choose the Threat or Consequence this barrier protects, then name a verifiable control.</div>`);
  }

  function scopeDuplicateCheck(kind, rawName, scope) {
    if (!scope || (kind !== 'threat' && kind !== 'consequence')) return null;
    const cand = normalizePhrase(rawName);
    const candTokens = phraseTokens(cand);
    if (candTokens.length < 2) return null;

    const roles = [['Top Event', scope.topEvent], ['Hazard', scope.hazard]];
    for (const [role, value] of roles) {
      const ref = normalizePhrase(value);
      const refTokens = phraseTokens(ref);
      if (!refTokens.length) continue;
      const exact = candTokens.join(' ') === refTokens.join(' ');
      const contained = cand.includes(ref) || ref.includes(cand);
      const refSet = new Set(refTokens);
      const shared = candTokens.filter(t => refSet.has(t));
      const union = new Set([...candTokens, ...refTokens]);
      const jaccard = shared.length / union.size;
      const bothLossOfControl = cand.includes('loss of control') && ref.includes('loss of control');
      if (exact || contained || jaccard >= 0.65 || (bothLossOfControl && shared.length >= 2)) {
        const side = kind === 'threat' ? 'trigger/cause before' : 'final harm after';
        return `“${String(rawName).trim()}” repeats or closely overlaps this diagram’s ${role} (“${value}”). Give it a distinct ${side} the Top Event.`;
      }
    }
    return null;
  }

  function resolveQuestionText(text, scope) {
    const te = scope && scope.topEvent ? `“${scope.topEvent}”` : 'this diagram’s Top Event';
    const hz = scope && scope.hazard ? `“${scope.hazard}”` : 'this diagram’s Hazard';
    return String(text || '').split('{topEvent}').join(te).split('{hazard}').join(hz);
  }

  // ------------------------------------------------------------
  // ISIT taxonomy — general reference dataset (offline)
  // ------------------------------------------------------------
  const ISIT_ROWS = (typeof window !== 'undefined' && Array.isArray(window.ISIT_TAXONOMY)) ? window.ISIT_TAXONOMY : [];
  const ISIT_DESCRIPTOR_INDEX = new Map();
  const ISIT_CATEGORY_INDEX = new Map();

  ISIT_ROWS.forEach((row) => {
    row._search = normalizePhrase(`${row.c} ${row.l1} ${row.l2} ${row.l3} ${row.l4} ${row.d}`);
    const name = row.l4 || row.l3 || row.l2;
    const key = normalizePhrase(name);
    if ((row.l3 || row.l4) && key && !ISIT_DESCRIPTOR_INDEX.has(key)) ISIT_DESCRIPTOR_INDEX.set(key, row);
    if (row.l2 && (row.l3 || row.l4)) {
      const catKey = normalizePhrase(row.l2);
      if (!ISIT_CATEGORY_INDEX.has(catKey)) {
        ISIT_CATEGORY_INDEX.set(catKey, { label: row.l2, l1: row.l1, children: [] });
      }
      const cat = ISIT_CATEGORY_INDEX.get(catKey);
      if (!cat.children.some(c => c.c === row.c)) cat.children.push(row);
    }
  });

  function isitTermLabel(row) {
    if (row.l4) {
      const words = row.l4.trim().split(/\s+/).length;
      if (words <= 2 && row.l3) return `${row.l3} — ${row.l4}`;
      return row.l4;
    }
    return row.l3 || row.l2 || '(untitled descriptor)';
  }

  function isitSuggestKind(row) {
    const text = normalizePhrase(`${row.l2} ${row.l3} ${row.l4} ${row.d}`);
    if (/\b(action taken|warning|restraint|offload|police|security|intervention|inspection|check\w*|audit|monitoring|procedure|barrier|training|screening|maintenance|supervision|verification)\b/.test(text)) {
      return /\b(evacuation|restraint|warning|police|security|intervention|offload|recovery|medical|firefighting|response)\b/.test(text)
        ? 'mitigationBarrier' : 'preventionBarrier';
    }
    if (/\b(loss of control|uncontrolled|loss of separation|runway incursion|excursion|runaway|thermal runaway|release of|flight deck intrusion|intrusion|upset|skid)\b/.test(text)) return 'topEvent';
    if (/\b(injur\w*|fatal\w*|death|damage|fire|smoke|burn\w*|collision|crash|delay|hull loss|inhalation|assault|harassment|harm|evacuation)\b/.test(text)) return 'consequence';
    if (/\b(error|defect|failure|contamination|leak|non-compliance|smoking|intoxication|fatigue|turbulence|bird strike|distract\w*|missing|wrong|breach|weapon|aggressive|abusive|dispute|threaten\w*|deficien\w*)\b/.test(text)) return 'threat';
    if (/\b(operation\w*|handling|transport\w*|storage|work|service|movement|carrying|activity)\b/.test(text)) return 'hazard';
    return 'threat';
  }

  function isitUmbrellaFor(rawName) {
    const cat = ISIT_CATEGORY_INDEX.get(normalizePhrase(rawName));
    return cat && cat.children.length >= 2 ? cat : null;
  }

  function isitUmbrellaGuidanceHtml(kind, cat) {
    const byKind = { hazard: [], topEvent: [], threat: [], consequence: [] };
    const seen = new Set();
    cat.children.forEach(row => {
      const k = isitSuggestKind(row);
      const name = row.l4 || row.l3;
      if (!name || seen.has(name)) return;
      seen.add(name);
      if (byKind[k] && byKind[k].length < 3) byKind[k].push(name);
    });
    const recommended = expectedCategoryForKind(kind);
    const order = [
      ['hazard', 'Hazard (normal activity)'],
      ['topEvent', 'Top Event (loss of control)'],
      ['threat', 'Threat (trigger/cause)'],
      ['consequence', 'Consequence (harm)']
    ];
    return order.filter(([k]) => byKind[k].length).map(([k, label]) =>
      `<div class="umbrella-option${k === recommended ? ' is-recommended' : ''}"><strong>${label}:</strong> ${esc(byKind[k].join(' / '))}</div>`
    ).join('') + `<div class="umbrella-note">ISIT “${esc(cat.label)}” has ${cat.children.length} descriptors — the bare category name is not a bowtie role.</div>`;
  }

  function isValidElementName(kind, rawName, opts = {}) {
    const trimmed = String(rawName || '').trim();
    if (!trimmed) return { valid: false, reason: 'Element name is required.' };
    if (trimmed.length < 3) return { valid: false, reason: 'Name must be at least 3 characters and describe a real bowtie element.' };
    if (!/[a-zA-Z\p{L}]/u.test(trimmed)) return { valid: false, reason: 'Name must contain words, not only numbers or symbols.' };
    if (/^(.)\1+$/u.test(trimmed.replace(/\s+/g, ''))) return { valid: false, reason: 'Repeated characters are not a valid element name.' };
    const lower = trimmed.toLowerCase().replace(/\s+/g, ' ');
    if (BLOCKED_ELEMENT_NAMES.has(lower)) {
      return { valid: false, reason: `"${trimmed}" is a generic placeholder. Enter a specific operational ${labelForKind(kind).toLowerCase()} name.` };
    }
    if ((kind === 'threat' || kind === 'consequence' || kind === 'topEvent' || kind === 'hazard') && /^(no|lack of|missing|absence of|without)\b/i.test(trimmed)) {
      return { valid: false, reason: `"${trimmed}" describes a missing control, not a ${labelForKind(kind).toLowerCase()}. Reword it as the actual hazard/threat/top event/consequence, then add the missing control as a Barrier.` };
    }
    if ((kind === 'preventionBarrier' || kind === 'mitigationBarrier' || kind === 'escalationBarrier') && VAGUE_BARRIER_PHRASES.has(lower)) {
      return { valid: false, reason: `"${trimmed}" is a vague wish, not a verifiable barrier. Specify a concrete hardware, procedural, or human control.` };
    }
    const ambiguous = detectAmbiguousTerm(trimmed);
    if (ambiguous) {
      const conf = AMBIGUOUS_TERMS[ambiguous];
      return {
        valid: false,
        reason: `"${trimmed}" is an ambiguous umbrella term — "${conf.label}" contains causes, states, controls and harms. Rephrase it as ${
          kind === 'topEvent' ? `a loss of control: ${conf.rephrase.topEvent}`
          : kind === 'consequence' ? `a final harm: ${conf.rephrase.consequence}`
          : kind === 'threat' ? `a specific trigger: ${conf.rephrase.threat}`
          : `a normal activity: ${conf.rephrase.hazard}`
        }.`
      };
    }
    const isitCat = isitUmbrellaFor(trimmed);
    if (isitCat) {
      const target = kind === 'topEvent' ? 'loss of control'
        : kind === 'consequence' ? 'harm'
        : kind === 'threat' ? 'trigger/cause' : 'normal activity';
      return {
        valid: false,
        reason: `"${trimmed}" is an ISIT umbrella category with ${isitCat.children.length} descriptors spanning multiple bowtie roles. Rephrase as a specific ${target} from that category.`
      };
    }
    if (opts.scope) {
      const overlap = scopeDuplicateCheck(kind, trimmed, opts.scope);
      if (overlap) return { valid: false, reason: overlap };
    }
    return { valid: true, reason: '' };
  }

  function evaluateValidation(kind, name, answers = {}, opts = {}) {
    const questions = VALIDATION_TESTS[kind] || [];
    const nameCheck = isValidElementName(kind, name, opts);
    const failedItems = [];
    const missingItems = [];
    let answeredCount = 0;
    let passedCount = 0;

    questions.forEach((q, idx) => {
      const ans = answers[q.id] || '';
      if (!ans) {
        missingItems.push({ index: idx, q });
      } else {
        answeredCount++;
        if (ans === q.expected) {
          passedCount++;
        } else {
          failedItems.push({ index: idx, q, answer: ans, reason: q.failReason });
        }
      }
    });

    const valid = nameCheck.valid && questions.length > 3 && passedCount === questions.length && missingItems.length === 0 && failedItems.length === 0;
    return {
      valid,
      nameCheck,
      total: questions.length,
      answeredCount,
      passedCount,
      failedItems,
      missingItems,
      ambiguousTerm: detectAmbiguousTerm(name),
      scopeConflict: scopeDuplicateCheck(kind, name, opts.scope)
    };
  }

  function buildValidationRecord(kind, name, answers = {}, opts = {}) {
    const questions = VALIDATION_TESTS[kind] || [];
    const stored = {};
    for (const q of questions) {
      stored[q.id] = answers[q.id] || q.expected;
    }
    return {
      validated: true,
      validatedName: String(name || '').trim(),
      answers: stored,
      scope: opts.scope ? { ...opts.scope } : null,
      validatedAt: new Date().toISOString()
    };
  }

  function isElementValidated(kind, item) {
    if (!item || !VALIDATION_TESTS[kind]) return false;
    const v = item.validation;
    if (!v || v.validated !== true) return false;
    if (String(v.validatedName || '').trim() !== String(item.name || '').trim()) return false;
    return evaluateValidation(kind, item.name, v.answers || {}).valid;
  }

  function markPrevalidated(kind, item) {
    const questions = VALIDATION_TESTS[kind] || [];
    const answers = {};
    for (const q of questions) answers[q.id] = q.expected;
    item.validation = buildValidationRecord(kind, item.name, answers);
    return item;
  }


  // Initialize default project after VALIDATION_TESTS is defined
  project = defaultProject();
  state = getActiveDiagram();
  selection = { kind: 'topEvent', id: state.topEvent.id };

  // History (undo/redo) per active diagram
  const history = { stack: [], index: -1, limit: 80, suspend: false };

  function getActiveDiagram() {
    return project.diagrams.find(d => d.id === project.activeDiagramId) || project.diagrams[0];
  }

  function syncStateRef() {
    state = getActiveDiagram();
  }

  // ------------------------------------------------------------
  // Hazard groups (several bowties share one hazard, different top events)
  // ------------------------------------------------------------
  function getHazardGroup(groupId) {
    if (!groupId) return null;
    return (project.hazardGroups || []).find(g => g.id === groupId) || null;
  }
  function diagramsInGroup(groupId) {
    if (!groupId) return [];
    return (project.diagrams || []).filter(d => d.groupId === groupId);
  }
  function ensureGroupForDiagram(diagram) {
    if (!diagram) return null;
    if (diagram.groupId) {
      const existing = getHazardGroup(diagram.groupId);
      if (existing) return existing;
    }
    const g = normalizeHazardGroup({
      id: uid('grp'),
      name: diagram.hazard?.name || diagram.name || 'Hazard group',
      hazard: {
        name: diagram.hazard?.name || 'Hazard',
        description: diagram.hazard?.description || '',
        eliminationNote: diagram.hazard?.eliminationNote || '',
        substitutionNote: diagram.hazard?.substitutionNote || ''
      }
    });
    project.hazardGroups = project.hazardGroups || [];
    project.hazardGroups.push(g);
    diagram.groupId = g.id;
    return g;
  }
  function syncHazardToGroup(diagram) {
    // If diagram belongs to a group, make its hazard the master and sync siblings.
    if (!diagram || !diagram.groupId) return;
    const g = getHazardGroup(diagram.groupId);
    if (!g) { diagram.groupId = null; return; }
    g.name = diagram.hazard?.name || g.name || 'Hazard group';
    g.hazard = {
      name: diagram.hazard?.name || g.hazard.name || 'Hazard',
      description: diagram.hazard?.description || '',
      eliminationNote: diagram.hazard?.eliminationNote || '',
      substitutionNote: diagram.hazard?.substitutionNote || ''
    };
    for (const d of diagramsInGroup(g.id)) {
      if (!d.hazard) d.hazard = { id: uid('haz'), name: g.hazard.name, description: g.hazard.description };
      d.hazard.name = g.hazard.name;
      d.hazard.description = g.hazard.description;
      d.hazard.eliminationNote = g.hazard.eliminationNote;
      d.hazard.substitutionNote = g.hazard.substitutionNote;
    }
  }
  function groupLabel(groupId) {
    const g = getHazardGroup(groupId);
    if (!g) return 'Ungrouped';
    return g.hazard?.name || g.name || 'Hazard group';
  }

  function snapshot() {
    return JSON.stringify({ project, selection, activePropTab });
  }

  function restoreSnapshot(snap) {
    const data = JSON.parse(snap);
    project = data.project;
    selection = data.selection;
    activePropTab = data.activePropTab || 'properties';
    syncStateRef();
  }

  function pushHistory() {
    if (history.suspend) return;
    const snap = snapshot();
    // trim redo branch
    history.stack = history.stack.slice(0, history.index + 1);
    // avoid duplicate snapshots
    if (history.stack[history.index] === snap) return;
    history.stack.push(snap);
    if (history.stack.length > history.limit) history.stack.shift();
    history.index = history.stack.length - 1;
  }

  function undo() {
    if (history.index <= 0) { toast('Nothing to undo'); return; }
    history.suspend = true;
    history.index--;
    restoreSnapshot(history.stack[history.index]);
    history.suspend = false;
    render();
    toast('Undo');
  }

  function redo() {
    if (history.index >= history.stack.length - 1) { toast('Nothing to redo'); return; }
    history.suspend = true;
    history.index++;
    restoreSnapshot(history.stack[history.index]);
    history.suspend = false;
    render();
    toast('Redo');
  }

  function commit(label) {
    // Normalize and push a history point, then render
    normalizeDiagram(state);
    pushHistory();
  }

  function mutate(fn, opts = {}) {
    const { silent = false, render: doRender = true } = opts;
    fn();
    normalizeDiagram(state);
    pushHistory();
    if (doRender) render();
  }

  function select(sel) {
    selection = sel;
    render();
  }

  function clearSelection() {
    selection = null;
    render();
  }

  function isSelected(kind, id) {
    return selection && selection.kind === kind && selection.id === id;
  }

  // ------------------------------------------------------------
  // Lookup helpers
  // ------------------------------------------------------------
  function findThreat(id) {
    return state.threats.find(t => t.id === id) || null;
  }
  function findConsequence(id) {
    return state.consequences.find(c => c.id === id) || null;
  }

  function findBarrierOnThreat(threatId, barrierId) {
    const t = findThreat(threatId);
    if (!t) return null;
    return t.barriers.find(b => b.id === barrierId) || null;
  }
  function findBarrierOnConsequence(consequenceId, barrierId) {
    const c = findConsequence(consequenceId);
    if (!c) return null;
    return c.barriers.find(b => b.id === barrierId) || null;
  }

  function findEscalationFactor(threatId, barrierId, escId) {
    const b = findBarrierOnThreat(threatId, barrierId) || findBarrierOnConsequence(threatId, barrierId);
    // threatId param is used as owner id; try both
    let barrier = null;
    let ownerSide = null;
    let ownerId = null;
    const bt = findBarrierOnThreat(threatId, barrierId);
    if (bt) { barrier = bt; ownerSide = 'threat'; ownerId = threatId; }
    else {
      const bc = findBarrierOnConsequence(threatId, barrierId);
      if (bc) { barrier = bc; ownerSide = 'consequence'; ownerId = threatId; }
    }
    if (!barrier) return null;
    const ef = barrier.escalationFactors.find(e => e.id === escId);
    if (!ef) return null;
    return { factor: ef, barrier, ownerSide, ownerId };
  }

  function locateEscalationFactor(escId) {
    for (const t of state.threats) {
      for (const b of t.barriers) {
        const ef = b.escalationFactors.find(e => e.id === escId);
        if (ef) return { factor: ef, barrier: b, ownerSide: 'threat', ownerId: t.id, threatId: t.id, barrierId: b.id };
      }
    }
    for (const c of state.consequences) {
      for (const b of c.barriers) {
        const ef = b.escalationFactors.find(e => e.id === escId);
        if (ef) return { factor: ef, barrier: b, ownerSide: 'consequence', ownerId: c.id, consequenceId: c.id, barrierId: b.id };
      }
    }
    return null;
  }

  function locateEscalationBarrier(escBarrierId) {
    for (const t of state.threats) {
      for (const b of t.barriers) {
        for (const ef of b.escalationFactors) {
          const eb = ef.barriers.find(x => x.id === escBarrierId);
          if (eb) return { barrier: eb, factor: ef, parentBarrier: b, ownerSide: 'threat', ownerId: t.id, threatId: t.id, barrierId: b.id, escalationFactorId: ef.id };
        }
      }
    }
    for (const c of state.consequences) {
      for (const b of c.barriers) {
        for (const ef of b.escalationFactors) {
          const eb = ef.barriers.find(x => x.id === escBarrierId);
          if (eb) return { barrier: eb, factor: ef, parentBarrier: b, ownerSide: 'consequence', ownerId: c.id, consequenceId: c.id, barrierId: b.id, escalationFactorId: ef.id };
        }
      }
    }
    return null;
  }

  function locateBarrier(barrierId) {
    for (const t of state.threats) {
      const b = t.barriers.find(x => x.id === barrierId);
      if (b) return { barrier: b, ownerSide: 'threat', ownerId: t.id, threatId: t.id };
    }
    for (const c of state.consequences) {
      const b = c.barriers.find(x => x.id === barrierId);
      if (b) return { barrier: b, ownerSide: 'consequence', ownerId: c.id, consequenceId: c.id };
    }
    return null;
  }

  function findSelected() {
    if (!selection) return null;
    const s = selection;
    switch (s.kind) {
      case 'hazard': return state.hazard.id === s.id ? { kind: 'hazard', item: state.hazard } : null;
      case 'topEvent': return state.topEvent.id === s.id ? { kind: 'topEvent', item: state.topEvent } : null;
      case 'threat': {
        const t = findThreat(s.id); return t ? { kind: 'threat', item: t } : null;
      }
      case 'consequence': {
        const c = findConsequence(s.id); return c ? { kind: 'consequence', item: c } : null;
      }
      case 'preventionBarrier': {
        const loc = locateBarrier(s.id);
        return loc && loc.ownerSide === 'threat' ? { kind: 'preventionBarrier', item: loc.barrier, ...loc } : null;
      }
      case 'mitigationBarrier': {
        const loc = locateBarrier(s.id);
        return loc && loc.ownerSide === 'consequence' ? { kind: 'mitigationBarrier', item: loc.barrier, ...loc } : null;
      }
      case 'escalationFactor': {
        const loc = locateEscalationFactor(s.id);
        return loc ? { kind: 'escalationFactor', item: loc.factor, ...loc } : null;
      }
      case 'escalationBarrier': {
        const loc = locateEscalationBarrier(s.id);
        return loc ? { kind: 'escalationBarrier', item: loc.barrier, ...loc } : null;
      }
      default: return null;
    }
  }

  // ------------------------------------------------------------
  // Mutations
  // ------------------------------------------------------------
  function getAllMainBarriers() {
    const out = [];
    for (const t of state.threats) {
      for (const b of t.barriers) out.push({ barrier: b, ownerSide: 'threat', ownerId: t.id, ownerName: t.name });
    }
    for (const c of state.consequences) {
      for (const b of c.barriers) out.push({ barrier: b, ownerSide: 'consequence', ownerId: c.id, ownerName: c.name });
    }
    return out;
  }

  function getAllEscalationFactors() {
    const out = [];
    for (const t of state.threats) {
      for (const b of t.barriers) {
        for (const ef of b.escalationFactors) {
          out.push({ factor: ef, barrier: b, ownerSide: 'threat', ownerId: t.id, ownerName: t.name });
        }
      }
    }
    for (const c of state.consequences) {
      for (const b of c.barriers) {
        for (const ef of b.escalationFactors) {
          out.push({ factor: ef, barrier: b, ownerSide: 'consequence', ownerId: c.id, ownerName: c.name });
        }
      }
    }
    return out;
  }

  function countValidationStatus() {
    let total = 2; // hazard + topEvent
    let validated = 0;
    if (isElementValidated('hazard', state.hazard)) validated++;
    if (isElementValidated('topEvent', state.topEvent)) validated++;

    for (const t of state.threats) {
      total++;
      if (isElementValidated('threat', t)) validated++;
      for (const b of t.barriers) {
        total++;
        if (isElementValidated('preventionBarrier', b)) validated++;
        for (const ef of b.escalationFactors) {
          total++;
          if (isElementValidated('escalationFactor', ef)) validated++;
          for (const eb of ef.barriers) {
            total++;
            if (isElementValidated('escalationBarrier', eb)) validated++;
          }
        }
      }
    }
    for (const c of state.consequences) {
      total++;
      if (isElementValidated('consequence', c)) validated++;
      for (const b of c.barriers) {
        total++;
        if (isElementValidated('mitigationBarrier', b)) validated++;
        for (const ef of b.escalationFactors) {
          total++;
          if (isElementValidated('escalationFactor', ef)) validated++;
          for (const eb of ef.barriers) {
            total++;
            if (isElementValidated('escalationBarrier', eb)) validated++;
          }
        }
      }
    }
    return { validated, total };
  }

  function addThreat() {
    openValidationDialog({ mode: 'add', kind: 'threat' });
  }

  function addConsequence() {
    openValidationDialog({ mode: 'add', kind: 'consequence' });
  }

  function getTargetThreatId() {
    if (!selection) return state.threats[0]?.id || null;
    if (selection.kind === 'threat') return selection.id;
    if (selection.kind === 'preventionBarrier') {
      const loc = locateBarrier(selection.id);
      if (loc && loc.ownerSide === 'threat') return loc.ownerId;
    }
    if (selection.kind === 'escalationFactor') {
      const loc = locateEscalationFactor(selection.id);
      if (loc && loc.ownerSide === 'threat') return loc.ownerId;
    }
    if (selection.kind === 'escalationBarrier') {
      const loc = locateEscalationBarrier(selection.id);
      if (loc && loc.ownerSide === 'threat') return loc.ownerId;
    }
    return state.threats[0]?.id || null;
  }

  function getTargetConsequenceId() {
    if (!selection) return state.consequences[0]?.id || null;
    if (selection.kind === 'consequence') return selection.id;
    if (selection.kind === 'mitigationBarrier') {
      const loc = locateBarrier(selection.id);
      if (loc && loc.ownerSide === 'consequence') return loc.ownerId;
    }
    if (selection.kind === 'escalationFactor') {
      const loc = locateEscalationFactor(selection.id);
      if (loc && loc.ownerSide === 'consequence') return loc.ownerId;
    }
    if (selection.kind === 'escalationBarrier') {
      const loc = locateEscalationBarrier(selection.id);
      if (loc && loc.ownerSide === 'consequence') return loc.ownerId;
    }
    return state.consequences[0]?.id || null;
  }

  function addPreventionBarrier() {
    if (state.threats.length === 0) {
      toast('Add and validate a Threat first before adding a Prevention barrier.');
      return;
    }
    openValidationDialog({
      mode: 'add',
      kind: 'preventionBarrier',
      targetId: getTargetThreatId()
    });
  }

  function addMitigationBarrier() {
    if (state.consequences.length === 0) {
      toast('Add and validate a Consequence first before adding a Mitigation barrier.');
      return;
    }
    openValidationDialog({
      mode: 'add',
      kind: 'mitigationBarrier',
      targetId: getTargetConsequenceId()
    });
  }

  function getTargetBarrierForEscalation() {
    if (!selection) return null;
    if (selection.kind === 'preventionBarrier' || selection.kind === 'mitigationBarrier') {
      return locateBarrier(selection.id);
    }
    if (selection.kind === 'escalationFactor') {
      const loc = locateEscalationFactor(selection.id);
      if (loc) return { barrier: loc.barrier, ownerSide: loc.ownerSide, ownerId: loc.ownerId };
    }
    if (selection.kind === 'escalationBarrier') {
      const loc = locateEscalationBarrier(selection.id);
      if (loc) return { barrier: loc.parentBarrier, ownerSide: loc.ownerSide, ownerId: loc.ownerId };
    }
    return null;
  }

  function addEscalationFactor() {
    const allBarriers = getAllMainBarriers();
    if (allBarriers.length === 0) {
      toast('Add and validate a Prevention or Mitigation barrier first.');
      return;
    }
    const target = getTargetBarrierForEscalation() || allBarriers[0];
    openValidationDialog({
      mode: 'add',
      kind: 'escalationFactor',
      targetId: target.barrier.id
    });
  }

  function addEscalationBarrier() {
    const allFactors = getAllEscalationFactors();
    if (allFactors.length === 0) {
      toast('Add and validate an Escalation factor first.');
      return;
    }
    let defaultFactorId = allFactors[0].factor.id;
    if (selection?.kind === 'escalationFactor') {
      defaultFactorId = selection.id;
    } else if (selection?.kind === 'escalationBarrier') {
      const ebLoc = locateEscalationBarrier(selection.id);
      if (ebLoc) defaultFactorId = ebLoc.factor.id;
    } else if (selection && (selection.kind === 'preventionBarrier' || selection.kind === 'mitigationBarrier')) {
      const loc = locateBarrier(selection.id);
      const lastEf = loc?.barrier.escalationFactors?.[loc.barrier.escalationFactors.length - 1];
      if (lastEf) defaultFactorId = lastEf.id;
    }
    openValidationDialog({
      mode: 'add',
      kind: 'escalationBarrier',
      targetId: defaultFactorId
    });
  }

  function removeSelectedElementRaw(sel) {
    const k = sel.kind;
    if (k === 'threat') {
      state.threats = state.threats.filter(t => t.id !== sel.item.id);
      selection = { kind: 'topEvent', id: state.topEvent.id };
    } else if (k === 'consequence') {
      state.consequences = state.consequences.filter(c => c.id !== sel.item.id);
      selection = { kind: 'topEvent', id: state.topEvent.id };
    } else if (k === 'preventionBarrier') {
      const t = findThreat(sel.threatId);
      if (t) t.barriers = t.barriers.filter(b => b.id !== sel.item.id);
      selection = t ? { kind: 'threat', id: t.id } : { kind: 'topEvent', id: state.topEvent.id };
    } else if (k === 'mitigationBarrier') {
      const c = findConsequence(sel.consequenceId);
      if (c) c.barriers = c.barriers.filter(b => b.id !== sel.item.id);
      selection = c ? { kind: 'consequence', id: c.id } : { kind: 'topEvent', id: state.topEvent.id };
    } else if (k === 'escalationFactor') {
      const b = sel.barrier;
      b.escalationFactors = b.escalationFactors.filter(e => e.id !== sel.item.id);
      selection = { kind: sel.ownerSide === 'threat' ? 'preventionBarrier' : 'mitigationBarrier', id: b.id };
    } else if (k === 'escalationBarrier') {
      const ef = sel.factor;
      ef.barriers = ef.barriers.filter(x => x.id !== sel.item.id);
      selection = { kind: 'escalationFactor', id: ef.id };
    }
  }

  function deleteSelected() {
    const sel = findSelected();
    if (!sel) { toast('Nothing selected.'); return; }
    const k = sel.kind;
    if (k === 'hazard' || k === 'topEvent') {
      toast('Hazard and Top Event cannot be deleted.');
      return;
    }
    if (!confirm(`Delete this ${labelForKind(k).toLowerCase()}?`)) return;
    removeSelectedElementRaw(sel);
    pushHistory();
    render();
    toast('Deleted');
  }

  function labelForKind(kind) {
    const map = {
      hazard: 'Hazard',
      topEvent: 'Top Event',
      threat: 'Threat',
      consequence: 'Consequence',
      preventionBarrier: 'Prevention Barrier',
      mitigationBarrier: 'Mitigation Barrier',
      escalationFactor: 'Escalation Factor',
      escalationBarrier: 'Escalation Barrier'
    };
    return map[kind] || kind;
  }

  // ------------------------------------------------------------
  // Layout + SVG rendering
  // ------------------------------------------------------------
  const L = {
    marginX: 40,
    marginY: 30,
    nodeW: 168,
    nodeH: 58,
    topEventR: 54,
    hazardW: 240,
    hazardH: 58,
    barrierW: 48,
    barrierH: 74,
    barrierGap: 28,
    branchGap: 24,
    branchPadY: 18,
    threatColGap: 36,
    consColGap: 36,
    centerGap: 70,
    escFactorW: 132,
    escFactorH: 44,
    escBarrierW: 38,
    escBarrierH: 56,
    escTopGap: 18,     // gap from bottom of main barrier to top of esc barrier
    escMidGap: 10,     // gap between esc barrier and esc factor
    escFactorGap: 10,
    escBottomPad: 10,
  };

  // ------------------------------------------------------------
  // Dark node palette & edge helpers (device-checker style)
  // ------------------------------------------------------------
  const CANVAS_BG = '#0b1220';
  const DARK_NODE = {
    hazard:            { border:'#f59e0b', bg:'#451a03', dot:'#fbbf24', label:'#fbbf24', text:'#fef3c7' },
    topEvent:          { border:'#ef4444', bg:'#450a0a', dot:'#f87171', label:'#f87171', text:'#fee2e2' },
    threat:            { border:'#38bdf8', bg:'#082f49', dot:'#7dd3fc', label:'#38bdf8', text:'#e0f2fe' },
    consequence:       { border:'#f472b6', bg:'#500724', dot:'#f9a8d4', label:'#f472b6', text:'#fce7f3' },
    preventionBarrier: { border:'#34d399', bg:'#022c22', dot:'#6ee7b7', label:'#34d399', text:'#d1fae5' },
    mitigationBarrier: { border:'#a78bfa', bg:'#2e1065', dot:'#c4b5fd', label:'#a78bfa', text:'#ede9fe' },
    escalationFactor:  { border:'#fb923c', bg:'#431407', dot:'#fdba74', label:'#fb923c', text:'#ffedd5' },
    escalationBarrier: { border:'#94a3b8', bg:'#1e293b', dot:'#cbd5e1', label:'#94a3b8', text:'#e2e8f0' },
  };

  function darkNodeColors(kind) {
    return DARK_NODE[kind] || { border:'#94a3b8', bg:'#1e293b', dot:'#cbd5e1', label:'#94a3b8', text:'#e2e8f0' };
  }

  function handleDot(cx, cy, color) {
    return `<circle cx="${cx}" cy="${cy}" r="4" fill="${CANVAS_BG}" stroke="${color}" stroke-width="2"/>`;
  }

  function branchHasSelection(barrier) {
    if (!selection) return false;
    const sid = selection.id;
    if ((selection.kind === 'preventionBarrier' || selection.kind === 'mitigationBarrier' || selection.kind === 'escalationBarrier') && sid === barrier.id) return true;
    return (barrier.escalationFactors || []).some(ef => {
      if (selection.kind === 'escalationFactor' && sid === ef.id) return true;
      return (ef.barriers || []).some(eb => selection.kind === 'escalationBarrier' && sid === eb.id);
    });
  }
  function isThreatBranchSelected(t) {
    if (!selection) return false;
    if (selection.kind === 'topEvent') return true;
    if (selection.kind === 'threat' && selection.id === t.threat.id) return true;
    return t.barriers.some(b => branchHasSelection(b.barrier));
  }
  function isConsBranchSelected(c) {
    if (!selection) return false;
    if (selection.kind === 'topEvent') return true;
    if (selection.kind === 'consequence' && selection.id === c.consequence.id) return true;
    return c.barriers.some(b => branchHasSelection(b.barrier));
  }

  function barrierBlockHeight(barrier) {
    const factors = (showEscalations ? (barrier.escalationFactors || []) : []);
    if (factors.length === 0) return L.barrierH;
    let h = L.barrierH + L.escTopGap;
    factors.forEach((ef, idx) => {
      const escBars = ef.barriers || [];
      if (escBars.length > 0) {
        h += escBars.length * L.escBarrierH + (escBars.length - 1) * 8;
        h += L.escMidGap + L.escFactorH;
      } else {
        // line + marker area + factor
        h += (L.escBarrierH / 2 + L.escMidGap) + L.escFactorH;
      }
      if (idx < factors.length - 1) h += L.escFactorGap;
    });
    h += L.escBottomPad;
    return h;
  }

  function branchHeight(item) {
    // item is threat or consequence (has barriers)
    const barriers = item.barriers || [];
    const nodeH = L.nodeH;
    let barAreaH = L.barrierH;
    for (const b of barriers) {
      barAreaH = Math.max(barAreaH, barrierBlockHeight(b));
    }
    // main row must fit node and barriers; barriers may extend below
    const topHalf = Math.max(nodeH / 2, L.barrierH / 2);
    let bottomHalf = Math.max(nodeH / 2, L.barrierH / 2);
    for (const b of barriers) {
      const bh = barrierBlockHeight(b);
      // barrier is centered on midline, so extends bh - L.barrierH/2 below midline? no.
      // We'll position main barrier centered on midline. Escalations hang below it.
      const below = (bh - L.barrierH / 2);
      bottomHalf = Math.max(bottomHalf, below);
    }
    return Math.max(100, topHalf + bottomHalf + L.branchPadY * 2);
  }

  function offsetOf(kind, id) {
    const o = state.layoutOverrides && state.layoutOverrides[kind + ':' + id];
    return (o && (o.dx || o.dy)) ? o : null;
  }

  function setNodeOffset(kind, id, dx, dy) {
    if (!state.layoutOverrides) state.layoutOverrides = {};
    const k = kind + ':' + id;
    dx = Math.round(dx); dy = Math.round(dy);
    if (dx === 0 && dy === 0) { delete state.layoutOverrides[k]; return; }
    state.layoutOverrides[k] = { dx, dy };
  }

  function clearLayoutOverrides() {
    state.layoutOverrides = {};
    renderDiagram();
    toast('Layout reset');
  }

  function computeLayout() {
    const leftCount = Math.max(state.threats.length, 1);
    const rightCount = Math.max(state.consequences.length, 1);

    const leftBranchHeights = state.threats.map(branchHeight);
    const rightBranchHeights = state.consequences.map(branchHeight);

    // ensure at least one placeholder height when empty
    if (leftBranchHeights.length === 0) leftBranchHeights.push(120);
    if (rightBranchHeights.length === 0) rightBranchHeights.push(120);

    const leftTotal = leftBranchHeights.reduce((a, b) => a + b, 0) + L.branchGap * (leftBranchHeights.length - 1);
    const rightTotal = rightBranchHeights.reduce((a, b) => a + b, 0) + L.branchGap * (rightBranchHeights.length - 1);
    const branchesTotal = Math.max(leftTotal, rightTotal, 180);

    const maxLeftBarriers = Math.max(0, ...state.threats.map(t => t.barriers.length));
    const maxRightBarriers = Math.max(0, ...state.consequences.map(c => c.barriers.length));

    const leftBarriersW = maxLeftBarriers > 0 ? maxLeftBarriers * L.barrierW + (maxLeftBarriers - 1) * L.barrierGap : 0;
    const rightBarriersW = maxRightBarriers > 0 ? maxRightBarriers * L.barrierW + (maxRightBarriers - 1) * L.barrierGap : 0;

    const leftColW = L.nodeW + L.threatColGap + (leftBarriersW > 0 ? leftBarriersW + L.centerGap : L.centerGap);
    const rightColW = (rightBarriersW > 0 ? rightBarriersW + L.centerGap : L.centerGap) + L.consColGap + L.nodeW;

    // Base (auto) positions; user drag offsets are applied on top.
    const baseTopEventX = L.marginX + leftColW + L.topEventR;
    const baseTopEventY = L.marginY + L.hazardH + 50 + branchesTotal / 2;
    const baseConsNodeX = L.marginX + leftColW + L.topEventR * 2 + rightColW - L.nodeW;

    const teOff = offsetOf('topEvent', state.topEvent.id) || { dx: 0, dy: 0 };
    const topEventX = baseTopEventX + (teOff.dx || 0);
    const topEventY = baseTopEventY + (teOff.dy || 0);

    const hzOff = offsetOf('hazard', state.hazard.id) || { dx: 0, dy: 0 };
    const hazardX = baseTopEventX + (hzOff.dx || 0);
    const hazardY = L.marginY + L.hazardH / 2 + (hzOff.dy || 0);

    // threat positions
    const threats = [];
    {
      let y = baseTopEventY - leftTotal / 2;
      state.threats.forEach((t, i) => {
        const h = leftBranchHeights[i];
        const midY = y + h / 2;
        const toff = offsetOf('threat', t.id) || { dx: 0, dy: 0 };
        const nodeX = L.marginX + (toff.dx || 0);
        const nodeY = midY - L.nodeH / 2 + (toff.dy || 0);
        const barriers = [];
        const bCount = t.barriers.length;
        const barriersStartX = L.marginX + L.nodeW + L.threatColGap;
        for (let bi = 0; bi < bCount; bi++) {
          const boff = offsetOf('preventionBarrier', t.barriers[bi].id) || { dx: 0, dy: 0 };
          const bx = barriersStartX + bi * (L.barrierW + L.barrierGap) + (boff.dx || 0);
          const by = midY - L.barrierH / 2 + (boff.dy || 0);
          barriers.push({ id: t.barriers[bi].id, x: bx, y: by, midY, barrier: t.barriers[bi] });
        }
        threats.push({ threat: t, x: nodeX, y: nodeY, midY, h, barriers });
        y += h + L.branchGap;
      });
    }

    // consequence positions
    const consequences = [];
    {
      let y = baseTopEventY - rightTotal / 2;
      state.consequences.forEach((c, i) => {
        const h = rightBranchHeights[i];
        const midY = y + h / 2;
        const coff = offsetOf('consequence', c.id) || { dx: 0, dy: 0 };
        const nodeX = baseConsNodeX + (coff.dx || 0);
        const nodeY = midY - L.nodeH / 2 + (coff.dy || 0);
        const barriers = [];
        const bCount = c.barriers.length;
        const barriersRightEdge = baseConsNodeX - L.consColGap;
        for (let bi = 0; bi < bCount; bi++) {
          const boff = offsetOf('mitigationBarrier', c.barriers[bi].id) || { dx: 0, dy: 0 };
          const bx = barriersRightEdge - (bCount - bi) * L.barrierW - (bCount - bi - 1) * L.barrierGap + (boff.dx || 0);
          const by = midY - L.barrierH / 2 + (boff.dy || 0);
          barriers.push({ id: c.barriers[bi].id, x: bx, y: by, midY, barrier: c.barriers[bi] });
        }
        consequences.push({ consequence: c, x: nodeX, y: nodeY, midY, h, barriers });
        y += h + L.branchGap;
      });
    }

    // Bounding box over all placed elements (so dragged nodes never clip).
    let minX = hazardX - L.hazardW / 2, maxX = hazardX + L.hazardW / 2;
    let minY = hazardY - L.hazardH / 2, maxY = hazardY + L.hazardH / 2;
    const ext = (x0, y0, x1, y1) => {
      if (x0 < minX) minX = x0;
      if (y0 < minY) minY = y0;
      if (x1 > maxX) maxX = x1;
      if (y1 > maxY) maxY = y1;
    };
    ext(topEventX - L.topEventR, topEventY - L.topEventR, topEventX + L.topEventR, topEventY + L.topEventR);
    threats.forEach(t => {
      ext(t.x, t.y, t.x + L.nodeW, t.y + L.nodeH);
      t.barriers.forEach(b => ext(b.x, b.y, b.x + L.barrierW, b.y + barrierBlockHeight(b.barrier)));
    });
    consequences.forEach(c => {
      ext(c.x, c.y, c.x + L.nodeW, c.y + L.nodeH);
      c.barriers.forEach(b => ext(b.x, b.y, b.x + L.barrierW, b.y + barrierBlockHeight(b.barrier)));
    });

    const totalW = maxX - minX + L.marginX * 2;
    const totalH = maxY - minY + L.marginY * 2;

    return {
      totalW, totalH, minX, minY, maxX, maxY,
      hazardX, hazardY,
      topEventX, topEventY,
      threats,
      consequences,
      maxLeftBarriers,
      maxRightBarriers
    };
  }

  function render() {
    syncStateRef();
    renderDiagramSelector();
    renderGroupMap();
    renderDiagram();
    renderOutline();
    renderRiskRegister();
    applyViewMode();
    renderProperties();
    renderOverview();
    document.getElementById('crumbName').textContent = state.name || 'Diagram';
    // ARMS badge in legend (created once)
    const legend = document.querySelector('.canvas-legend');
    if (legend && !document.getElementById('armsLegendBadge')) {
      const badge = document.createElement('span');
      badge.id = 'armsLegendBadge';
      badge.className = 'legend-item';
      badge.setAttribute('data-matrix-tip', 'ARMS Updated 5x5 (V2.6)\nSource: Proposed Matrices.xlsx\nTolerability: Tolerability Table (V1.2)');
      badge.innerHTML = '<span class="legend-dot" style="background:#1f6feb"></span>ARMS 5×5 (V2.6)';
      legend.appendChild(badge);
    }
    document.getElementById('projectName').value = state.name || '';
    document.getElementById('zoomLabel').textContent = Math.round(zoom * 100) + '%';
    syncFilterUI();
  }

  function applyViewMode() {
    const bowtie = document.getElementById('diagram');
    const outline = document.getElementById('outlineView');
    const register = document.getElementById('registerView');
    const isOutline = viewMode === 'outline';
    const isRegister = viewMode === 'register';
    const isBowtie = !isOutline && !isRegister;
    if (bowtie) bowtie.style.display = isBowtie ? '' : 'none';
    if (outline) outline.style.display = isOutline ? 'block' : 'none';
    if (register) register.style.display = isRegister ? 'block' : 'none';
    document.getElementById('btnViewBowtie')?.classList.toggle('active', isBowtie);
    document.getElementById('btnViewOutline')?.classList.toggle('active', isOutline);
    document.getElementById('btnViewRegister')?.classList.toggle('active', isRegister);
    const viewport = document.getElementById('canvasViewport');
    if (viewport) viewport.classList.toggle('outline-mode', isOutline || isRegister);
    document.querySelector('.canvas-legend')?.style && (document.querySelector('.canvas-legend').style.display = isBowtie ? '' : 'none');
    ['btnZoomOut','btnZoomIn','btnZoomFit','zoomLabel','btnResetLayout'].forEach(id => {
      const n = document.getElementById(id);
      if (n) n.style.display = isBowtie ? '' : 'none';
    });
    const gm = document.getElementById('groupMap');
    if (gm && isRegister) { gm.className = 'group-map'; gm.style.display = 'none'; }
  }

  function renderDiagramSelector() {
    const sel = document.getElementById('diagramSelect');
    if (!sel) return;
    const groups = project.hazardGroups || [];
    const grouped = new Map(); // groupId -> diagrams
    const ungrouped = [];
    for (const d of project.diagrams) {
      if (d.groupId && getHazardGroup(d.groupId)) {
        if (!grouped.has(d.groupId)) grouped.set(d.groupId, []);
        grouped.get(d.groupId).push(d);
      } else {
        ungrouped.push(d);
      }
    }
    const hasGroups = grouped.size > 0;
    let html = '';
    if (!hasGroups) {
      // flat (backward compatible)
      html = project.diagrams.map(d =>
        `<option value="${escAttr(d.id)}" ${d.id === project.activeDiagramId ? 'selected' : ''}>${esc(d.name || 'Untitled diagram')}</option>`
      ).join('');
    } else {
      for (const g of groups) {
        const ds = grouped.get(g.id);
        if (!ds || ds.length === 0) continue;
        const label = g.hazard?.name || g.name || 'Hazard group';
        html += `<optgroup label="Hazard: ${escAttr(label)}">` +
          ds.map(d => `<option value="${escAttr(d.id)}" ${d.id === project.activeDiagramId ? 'selected' : ''}>${esc(d.name || 'Untitled top event')}</option>`).join('') +
          `</optgroup>`;
      }
      if (ungrouped.length) {
        html += `<optgroup label="Ungrouped">` +
          ungrouped.map(d => `<option value="${escAttr(d.id)}" ${d.id === project.activeDiagramId ? 'selected' : ''}>${esc(d.name || 'Untitled diagram')}</option>`).join('') +
          `</optgroup>`;
      }
    }
    sel.innerHTML = html;
  }

  function renderGroupMap() {
    const el = document.getElementById('groupMap');
    if (!el) return;
    const group = state.groupId ? getHazardGroup(state.groupId) : null;
    const diagrams = group ? diagramsInGroup(group.id) : [];
    if (!group || diagrams.length < 2) {
      el.className = 'group-map';
      el.style.display = 'none';
      el.innerHTML = '';
      return;
    }
    const hazardName = group.hazard?.name || group.name || 'Hazard';
    const rowH = 32;
    const padY = 12;
    const h = padY * 2 + diagrams.length * rowH;
    const hazardW = 230;
    const teW = 280;
    const gap = 100;
    const leftX = 14;
    const hazardH = 46;
    const hazardY = h / 2 - hazardH / 2;
    const hazardCxRight = leftX + hazardW;
    const teX = leftX + hazardW + gap;
    const junctionX = leftX + hazardW + gap / 2;
    const w = teX + teW + 20;

    const cys = diagrams.map((_, i) => padY + i * rowH + (rowH - 24) / 2 + 12);
    const minCy = Math.min(...cys);
    const maxCy = Math.max(...cys);
    const teNodes = diagrams.map((d, i) => {
      const active = d.id === state.id;
      const y = padY + i * rowH + (rowH - 24) / 2;
      const cy = cys[i];
      const label = (d.topEvent?.name || d.name || 'Top event');
      const short = label.length > 36 ? label.slice(0, 35) + '…' : label;
      const fill = active ? '#f2a43b' : '#ffffff';
      const stroke = active ? '#d98b1f' : '#cbd5e1';
      const text = active ? '#ffffff' : '#334155';
      const dot = active ? '#fff7e6' : '#e2e8f0';
      const dotStroke = active ? '#ffffff' : '#94a3b8';
      return `
        <line x1="${junctionX}" y1="${cy}" x2="${teX}" y2="${cy}" stroke="${active ? '#f2a43b' : '#94a3b8'}" stroke-width="${active ? 2 : 1.4}" stroke-linecap="round"/>
        <circle cx="${junctionX}" cy="${cy}" r="2.5" fill="${active ? '#f2a43b' : '#94a3b8'}"/>
        <g class="gm-te-node ${active ? 'active' : ''}" data-switch-diagram="${escAttr(d.id)}" style="cursor:pointer">
          <title>Open top event: ${esc(label)}</title>
          <rect x="${teX}" y="${y}" rx="12" ry="12" width="${teW}" height="24" fill="${fill}" stroke="${stroke}" stroke-width="${active ? 2 : 1.2}"/>
          <circle cx="${teX + 14}" cy="${cy}" r="4" fill="${dot}" stroke="${dotStroke}" stroke-width="1"/>
          <text x="${teX + 26}" y="${cy + 4}" font-family="Inter, sans-serif" font-size="11" font-weight="${active ? 700 : 500}" fill="${text}">${esc(short)}</text>
        </g>`;
    }).join('');

    const connectors = `
      <line x1="${hazardCxRight}" y1="${h/2}" x2="${junctionX}" y2="${h/2}" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round"/>
      <line x1="${junctionX}" y1="${minCy}" x2="${junctionX}" y2="${maxCy}" stroke="#94a3b8" stroke-width="1.5" stroke-linecap="round"/>
      <circle cx="${junctionX}" cy="${h/2}" r="3" fill="#e2e8f0" stroke="#94a3b8" stroke-width="1"/>
    `;

    const hazardShort = hazardName.length > 30 ? hazardName.slice(0, 29) + '…' : hazardName;

    el.className = 'group-map show';
    el.style.display = 'block';
    el.innerHTML = `
      <div class="group-map-head">
        <span class="group-map-label">Hazard group — shared hazard connected to multiple top events</span>
        <span class="group-map-count">${diagrams.length} top events / bowties</span>
      </div>
      <div class="group-map-graph">
        <svg xmlns="http://www.w3.org/2000/svg" width="${Math.min(w, 920)}" height="${h}" viewBox="0 0 ${w} ${h}" role="img" aria-label="Hazard group connections">
          <g>
            <rect x="${leftX}" y="${hazardY}" rx="8" ry="8" width="${hazardW}" height="${hazardH}" fill="#fff1d6" stroke="#e7c98a" stroke-width="1.5"/>
            <text x="${leftX + 12}" y="${hazardY + 17}" font-family="Inter, sans-serif" font-size="9" font-weight="700" fill="#a07f1f" letter-spacing="0.4">SHARED HAZARD</text>
            <text x="${leftX + 12}" y="${hazardY + 34}" font-family="Inter, sans-serif" font-size="12" font-weight="700" fill="#7a5a1a">${esc(hazardShort)}</text>
          </g>
          ${connectors}
          ${teNodes}
        </svg>
      </div>
    `;
  }

  function syncFilterUI() {
    const fb = document.getElementById('filterBarrier');
    const te = document.getElementById('toggleEscalations');
    const tl = document.getElementById('toggleBarrierLabels');
    if (fb) fb.value = filterBarrier;
    if (te) te.checked = showEscalations;
    if (tl) tl.checked = showBarrierLabels;
    document.querySelectorAll('[data-prop-tab]').forEach(btn => {
      btn.classList.toggle('active', btn.getAttribute('data-prop-tab') === activePropTab);
    });
  }

  function renderOverview() {
    const threatCount = state.threats.length;
    const consCount = state.consequences.length;
    let prevBarriers = 0;
    let mitBarriers = 0;
    let escCount = 0;
    for (const t of state.threats) {
      prevBarriers += t.barriers.length;
      for (const b of t.barriers) {
        escCount += b.escalationFactors.length;
        for (const ef of b.escalationFactors) escCount += ef.barriers.length; // count esc barriers separately? no, keep simple
      }
    }
    for (const c of state.consequences) {
      mitBarriers += c.barriers.length;
      for (const b of c.barriers) {
        escCount += b.escalationFactors.length;
        for (const ef of b.escalationFactors) escCount += ef.barriers.length;
      }
    }
    // count escalation barriers properly
    let escBarrierCount = 0;
    for (const t of state.threats) for (const b of t.barriers) for (const ef of b.escalationFactors) escBarrierCount += ef.barriers.length;
    for (const c of state.consequences) for (const b of c.barriers) for (const ef of b.escalationFactors) escBarrierCount += ef.barriers.length;

    const valStats = countValidationStatus();
    const allValidated = valStats.validated === valStats.total;
    const weakPaths = [...state.threats.filter(t => barrierCoverageWeakness(t.barriers).weak).map(t=>({side:'Threat',name:t.name})),
                       ...state.consequences.filter(c => barrierCoverageWeakness(c.barriers).weak).map(c=>({side:'Consequence',name:c.name}))];
    const weakCount = weakPaths.length;
    const activeGroup = state.groupId ? getHazardGroup(state.groupId) : null;
    const groupSize = activeGroup ? diagramsInGroup(activeGroup.id).length : 0;
    const groupCard = activeGroup ? `
      <div class="stat-card" style="grid-column: 1 / -1; background:#f5f3ff; border-color:#c4b5fd;">
        <span class="stat-label" style="font-size:10px; text-transform:none; letter-spacing:0;">Hazard group</span>
        <div style="font-size:12px; font-weight:700; color:#4c1d95; margin-top:2px;">${esc(activeGroup.hazard?.name || activeGroup.name || 'Hazard group')}</div>
        <div style="font-size:10px; color:#6d28d9; margin-top:2px;">${groupSize} top event${groupSize === 1 ? '' : 's'} (bowties) share this hazard</div>
      </div>` : (project.hazardGroups?.length ? `
      <div class="stat-card" style="grid-column: 1 / -1; background:#fafafa; border-color:#e5e7eb;">
        <span class="stat-label" style="font-size:10px; text-transform:none; letter-spacing:0;">Hazard group</span>
        <div style="font-size:11px; color:#6b7280; margin-top:2px;">Ungrouped diagram. Use “+ top event” to group bowties under the same hazard.</div>
      </div>` : '');
    document.getElementById('overviewStats').innerHTML = `
      ${groupCard}
      <div class="stat-card"><span class="stat-value">${threatCount}</span><span class="stat-label">Threats</span></div>
      <div class="stat-card"><span class="stat-value">${consCount}</span><span class="stat-label">Consequences</span></div>
      <div class="stat-card"><span class="stat-value">${prevBarriers}</span><span class="stat-label">Prevention barriers</span></div>
      <div class="stat-card"><span class="stat-value">${mitBarriers}</span><span class="stat-label">Mitigation barriers</span></div>
      <div class="stat-card"><span class="stat-value">${countEscalationFactors()}</span><span class="stat-label">Escalation factors</span></div>
      <div class="stat-card"><span class="stat-value">${escBarrierCount}</span><span class="stat-label">Escalation barriers</span></div>
      <div class="stat-card" style="grid-column: 1 / -1; background:${weakCount ? '#fff7ed' : '#f2fbf5'}; border-color:${weakCount ? '#fed7aa' : '#b8dfc6'};">
        <span class="stat-value" style="color:${weakCount ? '#c2410c' : '#216842'}">${weakCount}</span>
        <span class="stat-label">${weakCount ? 'Weak-coverage paths (Admin/PPE only)' : 'No weak-coverage paths'}</span>
      </div>
      <div class="stat-card" style="grid-column: 1 / -1; background:${allValidated ? '#f2fbf5' : '#fff8e8'}; border-color:${allValidated ? '#b8dfc6' : '#edd095'};">
        <span class="stat-value" style="color:${allValidated ? '#216842' : '#8a5b08'}">${valStats.validated} / ${valStats.total}</span>
        <span class="stat-label">${allValidated ? 'All elements validated (5/5)' : 'Elements validated'}</span>
      </div>
    `;
  }

  function countEscalationFactors() {
    let n = 0;
    for (const t of state.threats) for (const b of t.barriers) n += b.escalationFactors.length;
    for (const c of state.consequences) for (const b of c.barriers) n += b.escalationFactors.length;
    return n;
  }

  function renderOutline() {
    const el = document.getElementById('outlineView');
    if (!el) return;
    const selId = selection?.id || null;
    const selKind = selection?.kind || null;
    const isSel = (kind,id) => selKind===kind && selId===id;

    const item = (kind, id, name, meta='', extraClass='') => `
      <button type="button" class="outline-item ${isSel(kind,id)?'is-selected':''} ${extraClass}" data-kind="${escAttr(kind)}" data-id="${escAttr(id)}">
        <span class="outline-item-name">${esc(name || '(unnamed)')}</span>
        ${meta ? `<span class="outline-item-meta">${meta}</span>` : ''}
      </button>`;

    const barrierMeta = (b) => {
      const bits = [];
      if (b.controlLevel) bits.push(esc(b.controlLevel));
      if (b.dependency) bits.push(esc(b.dependency));
      bits.push(esc(b.effectiveness || 'Not assessed'));
      if (isWeakControlLevel(b.controlLevel)) bits.push('<span class="pill pill-amber">Weak level</span>');
      return bits.join(' · ');
    };

    const allPrev = [];
    for (const t of state.threats) for (const b of (t.barriers||[])) allPrev.push({b, parent:t.name, threatId:t.id});
    const allMit = [];
    for (const c of state.consequences) for (const b of (c.barriers||[])) allMit.push({b, parent:c.name, consequenceId:c.id});
    const allEsc = [];
    const allEscBar = [];
    for (const t of state.threats) for (const b of (t.barriers||[])) for (const ef of (b.escalationFactors||[])) {
      allEsc.push({ef, parent:b.name, side:'Prevention'});
      for (const eb of (ef.barriers||[])) allEscBar.push({b:eb, parent:ef.name, side:'Prevention'});
    }
    for (const c of state.consequences) for (const b of (c.barriers||[])) for (const ef of (b.escalationFactors||[])) {
      allEsc.push({ef, parent:b.name, side:'Mitigation'});
      for (const eb of (ef.barriers||[])) allEscBar.push({b:eb, parent:ef.name, side:'Mitigation'});
    }

    const weakThreats = state.threats.filter(t => barrierCoverageWeakness(t.barriers).weak).length;
    const weakCons = state.consequences.filter(c => barrierCoverageWeakness(c.barriers).weak).length;

    const section = (title, count, content, note='') => `
      <section class="outline-section">
        <div class="outline-section-head">
          <h3>${esc(title)}</h3>
          <span class="outline-count">${count}</span>
        </div>
        ${note ? `<div class="outline-note">${note}</div>` : ''}
        <div class="outline-list">${content || '<div class="outline-empty">None</div>'}</div>
      </section>`;

    el.innerHTML = `
      <div class="outline-header">
        <div>
          <div class="outline-title">Structured bowtie view</div>
          <div class="outline-sub">Same data as the bowtie diagram, shown in hierarchy order. Click any item to edit it.</div>
        </div>
        <div class="outline-summary">
          ${(weakThreats+weakCons) ? `<span class="pill pill-red">${weakThreats+weakCons} weak-coverage path(s)</span>` : `<span class="pill pill-green">No weak coverage</span>`}
        </div>
      </div>
      <div class="outline-grid">
        ${section('Hazard', 1, item('hazard', state.hazard.id, state.hazard.name, esc(state.hazard.description || '')), 
          `<strong>Elimination:</strong> ${esc(state.hazard.eliminationNote||'Not assessed')}<br><strong>Substitution:</strong> ${esc(state.hazard.substitutionNote||'Not assessed')}`)}
        ${section('Top Event', 1, item('topEvent', state.topEvent.id, state.topEvent.name, esc(state.topEvent.description || '')))}
        ${section('Threats', state.threats.length, state.threats.map(t => {
          const weak = barrierCoverageWeakness(t.barriers).weak;
          return `<div class="outline-group ${weak?'is-weak':''}">
            ${item('threat', t.id, t.name, `Likelihood ${t.likelihood||3} · ${t.barriers.length} prevention barrier(s) ${weak?'<span class="pill pill-amber">WEAK COVERAGE</span>':''}`)}
          </div>`;
        }).join(''))}
        ${section('Consequences', state.consequences.length, state.consequences.map(c => {
          const weak = barrierCoverageWeakness(c.barriers).weak;
          return `<div class="outline-group ${weak?'is-weak':''}">
            ${item('consequence', c.id, c.name, `Severity ${c.severity||3} · ${c.barriers.length} mitigation barrier(s) ${weak?'<span class="pill pill-amber">WEAK COVERAGE</span>':''}`)}
          </div>`;
        }).join(''))}
        ${section('Preventive Barriers', allPrev.length, allPrev.map(({b,parent,threatId}) =>
          item('preventionBarrier', b.id, b.name, `Threat: ${esc(parent)} · ${barrierMeta(b)}`)
        ).join(''))}
        ${section('Recovery Barriers', allMit.length, allMit.map(({b,parent,consequenceId}) =>
          item('mitigationBarrier', b.id, b.name, `Consequence: ${esc(parent)} · ${barrierMeta(b)}`)
        ).join(''))}
        ${section('Escalation Factors', allEsc.length, allEsc.map(({ef,parent,side}) =>
          item('escalationFactor', ef.id, ef.name, `${esc(side)} barrier: ${esc(parent)} · ${ef.barriers.length} escalation barrier(s)`)
        ).join(''))}
        ${section('Escalation Factor Barriers', allEscBar.length, allEscBar.map(({b,parent,side}) =>
          item('escalationBarrier', b.id, b.name, `Escalation factor: ${esc(parent)} · ${barrierMeta(b)}`)
        ).join(''))}
      </div>`;
  }

  function renderDiagram() {
    const layout = computeLayout();
    const W = Math.max(900, layout.totalW);
    const H = Math.max(420, layout.totalH);
    const vbX = layout.minX - L.marginX;
    const vbY = layout.minY - L.marginY;

    let svg = '';
    svg += `<svg class="bowtie-svg" xmlns="http://www.w3.org/2000/svg" width="${W}" height="${H}" viewBox="${vbX} ${vbY} ${W} ${H}" role="img" aria-label="Bowtie diagram">`;
    svg += defs();
    svg += `<rect x="${vbX}" y="${vbY}" width="${W}" height="${H}" fill="transparent"/>`;

    // Title (subtle)
    svg += `<text x="${vbX + W/2}" y="${vbY + H - 14}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" fill="#475569">Generated with BowTieRA</text>`;

    // Hazard -> Top Event connector
    const hzBottom = layout.hazardY + L.hazardH / 2;
    const teTop = layout.topEventY - L.topEventR;
    const hzSelected = isSelected('hazard', state.hazard.id) || isSelected('topEvent', state.topEvent.id);
    svg += `<line x1="${layout.hazardX}" y1="${hzBottom}" x2="${layout.topEventX}" y2="${teTop}" stroke="${hzSelected ? '#f59e0b' : '#475569'}" stroke-width="${hzSelected ? 3 : 2}" class="${hzSelected ? 'edge-animated' : ''}"/>`;
    svg += handleDot(layout.hazardX, hzBottom, '#f59e0b');
    svg += handleDot(layout.topEventX, teTop, '#ef4444');

    // Hazard
    svg += nodeRect(layout.hazardX - L.hazardW / 2, layout.hazardY - L.hazardH / 2, L.hazardW, L.hazardH, {
      kind: 'hazard',
      id: state.hazard.id,
      label: state.hazard.name,
      sublabel: 'HAZARD',
      fill: '#fff8df',
      stroke: '#e4c96a',
      text: '#5a4a1a',
      sublabelColor: '#a07f1f',
      rx: 6,
      selected: isSelected('hazard', state.hazard.id),
      validated: isElementValidated('hazard', state.hazard),
      fontSize: 12.5
    });

    // Top Event
    svg += topEventCircle(layout.topEventX, layout.topEventY, L.topEventR, state.topEvent);

    // Threat branches
    layout.threats.forEach((t) => {
      svg += threatBranch(t, layout.topEventX, layout.topEventY);
    });

    // Consequence branches
    layout.consequences.forEach((c) => {
      svg += consequenceBranch(c, layout.topEventX, layout.topEventY);
    });

    // Empty side hints
    if (state.threats.length === 0) {
      const x = L.marginX + 10;
      const y = layout.topEventY;
      svg += emptyHint(x, y - 30, 180, 60, 'No threats', 'Add a threat from the palette');
    }
    if (state.consequences.length === 0) {
      const x = layout.topEventX + L.topEventR + 40;
      const y = layout.topEventY;
      svg += emptyHint(x, y - 30, 180, 60, 'No consequences', 'Add a consequence from the palette');
    }

    svg += `</svg>`;

    const diagram = document.getElementById('diagram');
    diagram.innerHTML = svg;
    diagram.style.transform = `scale(${zoom})`;
    // set a min width so scrolling works when zoomed
    diagram.style.width = (W * zoom) + 'px';
    diagram.style.height = (H * zoom) + 'px';
  }

  function defs() {
    return `
    <defs>
      <filter id="selShadow" x="-10%" y="-10%" width="130%" height="140%">
        <feDropShadow dx="0" dy="1" stdDeviation="2" flood-color="#1f6feb" flood-opacity="0.25"/>
      </filter>
      <filter id="selGlow" x="-40%" y="-40%" width="180%" height="180%">
        <feDropShadow dx="0" dy="0" stdDeviation="3" flood-color="#f59e0b" flood-opacity="0.55"/>
      </filter>
    </defs>`;
  }

  function emptyHint(x, y, w, h, title, sub) {
    return `
      <g>
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="#0f172a" stroke="#334155" stroke-dasharray="5 4"/>
        <text x="${x + w/2}" y="${y + 26}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="600" fill="#94a3b8">${esc(title)}</text>
        <text x="${x + w/2}" y="${y + 42}" text-anchor="middle" font-family="Inter, sans-serif" font-size="10" fill="#64748b">${esc(sub)}</text>
      </g>`;
  }

  function unvalidatedBadgeSvg(cx, cy) {
    return `<g aria-label="Unvalidated element"><circle cx="${cx}" cy="${cy}" r="7" fill="#d97706" stroke="#fff" stroke-width="1.5"/><text x="${cx}" y="${cy + 3.2}" text-anchor="middle" font-family="Inter, sans-serif" font-size="9" font-weight="800" fill="#fff">!</text><title>Unvalidated — select and pass the 5-question test</title></g>`;
  }

  function nodeRect(x, y, w, h, opts) {
    const {
      kind, id, label, sublabel,
      selected = false, validated = true, fontSize = 12, dataExtra = ''
    } = opts;
    const c = darkNodeColors(kind);
    const stroke = selected ? '#f59e0b' : (!validated ? '#fbbf24' : c.border);
    const sw = selected ? 3 : 2;
    const dash = !validated && !selected ? ' stroke-dasharray="4 3"' : '';
    const filter = selected ? ' filter="url(#selGlow)"' : '';
    const lines = truncateLines(wrapText(label, Math.floor(w / 7.2)), 2);
    const lineH = fontSize + 3;
    const headerH = 18;
    const textBlockH = lines.length * lineH;
    const startY = y + headerH + (h - headerH - textBlockH) / 2 + fontSize - 2;
    const sub = (sublabel || kind).toUpperCase();
    const dotX = x + 12;
    const dotY = y + 13;

    let tspan = '';
    lines.forEach((line, i) => {
      tspan += `<tspan x="${x + w / 2}" dy="${i === 0 ? 0 : lineH}">${esc(line)}</tspan>`;
    });

    return `
      <g class="node" data-kind="${esc(kind)}" data-id="${esc(id)}" ${dataExtra} style="cursor:grab">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="8" fill="${c.bg}" stroke="${stroke}" stroke-width="${sw}"${dash}${filter}/>
        <circle cx="${dotX}" cy="${dotY}" r="3" fill="${c.dot}"/>
        <text x="${dotX + 8}" y="${dotY + 3.2}" text-anchor="start" font-family="Inter, sans-serif" font-size="8" font-weight="700" letter-spacing="0.7" fill="${c.label}">${esc(sub)}</text>
        <text x="${x + w / 2}" y="${startY}" text-anchor="middle" font-family="Inter, sans-serif" font-size="${fontSize}" font-weight="600" fill="${c.text}">${tspan}</text>
        ${!validated ? unvalidatedBadgeSvg(x + w - 4, y + 4) : ''}
      </g>`;
  }

  function topEventCircle(cx, cy, r, topEvent) {
    const selected = isSelected('topEvent', topEvent.id);
    const validated = isElementValidated('topEvent', topEvent);
    const c = darkNodeColors('topEvent');
    const stroke = selected ? '#f59e0b' : (!validated ? '#fbbf24' : c.border);
    const sw = selected ? 3.5 : 2.5;
    const dash = !validated && !selected ? ' stroke-dasharray="4 3"' : '';
    const filter = selected ? ' filter="url(#selGlow)"' : '';
    const lines = truncateLines(wrapText(topEvent.name, 14), 3);
    const lineH = 13;
    const labelY = cy - (lines.length * lineH) / 2 - 4;
    const startY = cy - (lines.length * lineH) / 2 + 12;

    let tspans = '';
    lines.forEach((line, i) => {
      tspans += `<tspan x="${cx}" dy="${i === 0 ? 0 : lineH}">${esc(line)}</tspan>`;
    });

    return `
      <g class="node" data-kind="topEvent" data-id="${esc(topEvent.id)}" style="cursor:grab">
        <circle cx="${cx}" cy="${cy}" r="${r}" fill="${c.bg}" stroke="${stroke}" stroke-width="${sw}"${dash}${filter}/>
        <circle cx="${cx}" cy="${cy}" r="${r - 6}" fill="none" stroke="${c.border}" stroke-width="1" opacity="0.45"/>
        <text x="${cx}" y="${labelY}" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="700" letter-spacing="0.6" fill="${c.label}">TOP EVENT</text>
        <text x="${cx}" y="${startY}" text-anchor="middle" font-family="Inter, sans-serif" font-size="12" font-weight="700" fill="${c.text}">${tspans}</text>
        ${!validated ? unvalidatedBadgeSvg(cx + r * 0.72, cy - r * 0.72) : ''}
      </g>`;
  }

  function barrierMatchesFilter(barrier) {
    if (filterBarrier === 'all') return true;
    const eff = (barrier.effectiveness || '').toLowerCase();
    const type = (barrier.type || '').toLowerCase();
    if (filterBarrier === 'ineffective') return eff === 'ineffective' || eff === 'not assessed';
    if (filterBarrier === 'partial') return eff === 'partially effective';
    if (filterBarrier === 'effective') return eff === 'effective';
    if (filterBarrier === 'human') return type.includes('human') || type.includes('procedural');
    if (filterBarrier === 'hardware') return type.includes('hardware') || type.includes('technical');
    return true;
  }

  function barrierRect(x, y, w, h, opts) {
    const { kind, id, label, selected, validated = true, dataExtra = '', effectiveness, dimmed = false } = opts;
    const c = darkNodeColors(kind);
    const selStroke = selected ? '#f59e0b' : (!validated ? '#fbbf24' : c.border);
    const selStrokeW = selected ? 2.6 : (!validated ? 1.8 : 1.6);
    const dash = !validated && !selected ? ' stroke-dasharray="4 3"' : '';
    const filter = selected ? ' filter="url(#selGlow)"' : '';
    const lines = truncateLines(wrapText(label, 8), 3);
    const lineH = 9.5;
    const startY = y + h + 10;
    const opacity = dimmed ? 0.25 : 1;

    let tspans = '';
    lines.forEach((line, i) => {
      tspans += `<tspan x="${x + w / 2}" dy="${i === 0 ? 0 : lineH}">${esc(line)}</tspan>`;
    });

    // effectiveness indicator dot
    let effColor = '#64748b';
    if (effectiveness === 'Effective') effColor = '#34d399';
    else if (effectiveness === 'Partially effective') effColor = '#fbbf24';
    else if (effectiveness === 'Ineffective') effColor = '#f87171';

    const labelSvg = showBarrierLabels
      ? `<text x="${x + w / 2}" y="${startY}" text-anchor="middle" font-family="Inter, sans-serif" font-size="8.5" font-weight="500" fill="#94a3b8">${tspans}</text>`
      : '';

    return `
      <g class="node" data-kind="${esc(kind)}" data-id="${esc(id)}" ${dataExtra} style="cursor:grab" opacity="${opacity}">
        <rect x="${x}" y="${y}" width="${w}" height="${h}" rx="6" fill="${c.bg}" stroke="${selStroke}" stroke-width="${selStrokeW}"${dash}${filter}/>
        <rect x="${x + 7}" y="${y + 8}" width="${w - 14}" height="${h - 28}" rx="2" fill="${c.dot}" opacity="0.28"/>
        <rect x="${x + 10}" y="${y + h - 16}" width="${w - 20}" height="6" rx="2" fill="${c.dot}" opacity="0.55"/>
        <circle cx="${x + w - 6}" cy="${y + 6}" r="3" fill="${effColor}" stroke="${CANVAS_BG}" stroke-width="1"/>
        <title>${esc(label)} (${esc(effectiveness || 'Not assessed')})${validated ? '' : ' — Unvalidated'}</title>
        ${!validated ? unvalidatedBadgeSvg(x + 2, y + 2) : ''}
        ${labelSvg}
      </g>`;
  }

  function escalationFactorNode(x, y, w, h, ef, selected) {
    const validated = isElementValidated('escalationFactor', ef);
    const c = darkNodeColors('escalationFactor');
    const stroke = selected ? '#f59e0b' : (!validated ? '#fbbf24' : c.border);
    const sw = selected ? 2.6 : 1.6;
    const dash = !validated && !selected ? ' stroke-dasharray="4 3"' : '';
    const filter = selected ? ' filter="url(#selGlow)"' : '';
    const lines = truncateLines(wrapText(ef.name, 20), 2);
    const lineH = 11;
    const startY = y + (h - (lines.length - 1) * lineH) / 2 + 4;

    let tspans = '';
    lines.forEach((line, i) => {
      tspans += `<tspan x="${x + w/2}" dy="${i === 0 ? 0 : lineH}">${esc(line)}</tspan>`;
    });

    // parallelogram-ish look using polygon
    const skew = 10;
    const points = `${x+skew},${y} ${x+w},${y} ${x+w-skew},${y+h} ${x},${y+h}`;
    return `
      <g class="node" data-kind="escalationFactor" data-id="${esc(ef.id)}" style="cursor:grab">
        <polygon points="${points}" fill="${c.bg}" stroke="${stroke}" stroke-width="${sw}"${dash}${filter}/>
        <text x="${x + w/2}" y="${startY}" text-anchor="middle" font-family="Inter, sans-serif" font-size="9.5" font-weight="600" fill="${c.text}">${tspans}</text>
        ${!validated ? unvalidatedBadgeSvg(x + w - 4, y + 4) : ''}
      </g>`;
  }

  function escalationEdge(a, b) {
    return `<line x1="${a.x}" y1="${a.y}" x2="${b.x}" y2="${b.y}" stroke="#64748b" stroke-width="1.5" stroke-dasharray="4 3"/>`;
  }

  function escalationChain(b) {
    const barrier = b.barrier;
    const factors = showEscalations ? (barrier.escalationFactors || []) : [];
    if (factors.length === 0) return '';

    const barBottom = b.y + L.barrierH;
    const cx = b.x + L.barrierW / 2;
    let out = '';
    let cursorY = barBottom + L.escTopGap;
    let prevAnchor = { x: cx, y: barBottom };

    factors.forEach((ef) => {
      const efOff = offsetOf('escalationFactor', ef.id) || { dx: 0, dy: 0 };
      const escBars = ef.barriers || [];

      if (escBars.length > 0) {
        let baseY = cursorY;
        const anchors = [];
        escBars.forEach((eb) => {
          const ebOff = offsetOf('escalationBarrier', eb.id) || { dx: 0, dy: 0 };
          const eby = baseY + (ebOff.dy || 0);
          const ebx = cx - L.escBarrierW / 2 + (ebOff.dx || 0);
          anchors.push({ top: { x: ebx + L.escBarrierW / 2, y: eby }, bottom: { x: ebx + L.escBarrierW / 2, y: eby + L.escBarrierH } });
          out += barrierRect(ebx, eby, L.escBarrierW, L.escBarrierH, {
            kind: 'escalationBarrier',
            id: eb.id,
            label: eb.name,
            selected: isSelected('escalationBarrier', eb.id),
            validated: isElementValidated('escalationBarrier', eb),
            effectiveness: eb.effectiveness,
            dimmed: !barrierMatchesFilter(eb)
          });
          baseY += L.escBarrierH + 8;
        });
        const baseFactorY = baseY - 8 + L.escMidGap;
        const factorY = baseFactorY + (efOff.dy || 0);
        const factorX = cx - L.escFactorW / 2 + (efOff.dx || 0);
        const factorTop = { x: factorX + L.escFactorW / 2, y: factorY };

        out += escalationEdge(prevAnchor, anchors[0].top);
        for (let i = 1; i < anchors.length; i++) out += escalationEdge(anchors[i - 1].bottom, anchors[i].top);
        out += escalationEdge(anchors[anchors.length - 1].bottom, factorTop);
        out += escalationFactorNode(factorX, factorY, L.escFactorW, L.escFactorH, ef, isSelected('escalationFactor', ef.id));

        cursorY = baseFactorY + L.escFactorH + L.escFactorGap;
        prevAnchor = { x: factorTop.x, y: factorY + L.escFactorH };
      } else {
        const baseFactorY = cursorY + L.escBarrierH / 2 + L.escMidGap;
        const factorY = baseFactorY + (efOff.dy || 0);
        const factorX = cx - L.escFactorW / 2 + (efOff.dx || 0);
        const factorTop = { x: factorX + L.escFactorW / 2, y: factorY };

        out += escalationEdge(prevAnchor, factorTop);
        out += `<circle cx="${cx}" cy="${(cursorY + factorY) / 2}" r="3" fill="#334155" stroke="#64748b" stroke-width="1"/>`;
        out += escalationFactorNode(factorX, factorY, L.escFactorW, L.escFactorH, ef, isSelected('escalationFactor', ef.id));

        cursorY = baseFactorY + L.escFactorH + L.escFactorGap;
        prevAnchor = { x: factorTop.x, y: factorY + L.escFactorH };
      }
    });

    return out;
  }

  function threatBranch(t, topEventX, topEventY) {
    const threat = t.threat;
    let out = '';

    const branchSel = isThreatBranchSelected(t);
    const threatRightX = t.x + L.nodeW;
    const threatCy = t.y + L.nodeH / 2;
    const teLeftX = topEventX - L.topEventR;
    const teCy = topEventY;

    const edge = (x1, y1, x2, y2) =>
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${branchSel ? '#f59e0b' : '#475569'}" stroke-width="${branchSel ? 3 : 2}" class="${branchSel ? 'edge-animated' : ''}"/>`;

    if (t.barriers.length === 0) {
      out += edge(threatRightX, threatCy, teLeftX, teCy);
    } else {
      let prevX = threatRightX, prevY = threatCy;
      t.barriers.forEach((b) => {
        const bCy = b.y + L.barrierH / 2;
        out += edge(prevX, prevY, b.x, bCy);
        prevX = b.x + L.barrierW;
        prevY = bCy;
      });
      out += edge(prevX, prevY, teLeftX, teCy);
    }

    out += handleDot(teLeftX, teCy, '#ef4444');
    out += handleDot(threatRightX, threatCy, '#38bdf8');

    out += nodeRect(t.x, t.y, L.nodeW, L.nodeH, {
      kind: 'threat',
      id: threat.id,
      label: threat.name,
      sublabel: 'THREAT',
      selected: isSelected('threat', threat.id),
      validated: isElementValidated('threat', threat),
      fontSize: 12
    });

    t.barriers.forEach((b) => {
      out += barrierRect(b.x, b.y, L.barrierW, L.barrierH, {
        kind: 'preventionBarrier',
        id: b.barrier.id,
        label: b.barrier.name,
        selected: isSelected('preventionBarrier', b.barrier.id),
        validated: isElementValidated('preventionBarrier', b.barrier),
        effectiveness: b.barrier.effectiveness,
        dimmed: !barrierMatchesFilter(b.barrier)
      });
      out += escalationChain(b);
    });

    return out;
  }

  function consequenceBranch(c, topEventX, topEventY) {
    const cons = c.consequence;
    let out = '';

    const branchSel = isConsBranchSelected(c);
    const teRightX = topEventX + L.topEventR;
    const teCy = topEventY;
    const consLeftX = c.x;
    const consCy = c.y + L.nodeH / 2;

    const edge = (x1, y1, x2, y2) =>
      `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" stroke="${branchSel ? '#f59e0b' : '#475569'}" stroke-width="${branchSel ? 3 : 2}" class="${branchSel ? 'edge-animated' : ''}"/>`;

    if (c.barriers.length === 0) {
      out += edge(teRightX, teCy, consLeftX, consCy);
    } else {
      let prevX = teRightX, prevY = teCy;
      c.barriers.forEach((b) => {
        const bCy = b.y + L.barrierH / 2;
        out += edge(prevX, prevY, b.x, bCy);
        prevX = b.x + L.barrierW;
        prevY = bCy;
      });
      out += edge(prevX, prevY, consLeftX, consCy);
    }

    out += handleDot(teRightX, teCy, '#ef4444');
    out += handleDot(consLeftX, consCy, '#f472b6');

    out += nodeRect(c.x, c.y, L.nodeW, L.nodeH, {
      kind: 'consequence',
      id: cons.id,
      label: cons.name,
      sublabel: 'CONSEQUENCE',
      selected: isSelected('consequence', cons.id),
      validated: isElementValidated('consequence', cons),
      fontSize: 12
    });

    c.barriers.forEach((b) => {
      out += barrierRect(b.x, b.y, L.barrierW, L.barrierH, {
        kind: 'mitigationBarrier',
        id: b.barrier.id,
        label: b.barrier.name,
        selected: isSelected('mitigationBarrier', b.barrier.id),
        validated: isElementValidated('mitigationBarrier', b.barrier),
        effectiveness: b.barrier.effectiveness,
        dimmed: !barrierMatchesFilter(b.barrier)
      });
      out += escalationChain(b);
    });

    return out;
  }

  function renderProperties() {
    const body = document.getElementById('propertiesBody');
    const footer = document.getElementById('propertiesFooter');
    const badge = document.getElementById('propTypeBadge');
    const sel = findSelected();

    if (!sel) {
      badge.textContent = 'None';
      badge.style.background = '#f0f3f6';
      badge.style.color = '#6b7c8f';
      footer.style.display = 'none';
      body.innerHTML = `
        <div class="empty-props">
          <div class="empty-props-icon">
            <svg width="32" height="32" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5"><path d="M12 20h9"/><path d="M16.5 3.5a2.121 2.121 0 0 1 3 3L7 19l-4 1 1-4 12.5-12.5z"/></svg>
          </div>
          <p class="empty-props-title">No selection</p>
          <p class="empty-props-text">Select an element on the diagram to view and edit its properties.</p>
        </div>`;
      return;
    }

    const kind = sel.kind;
    const item = sel.item;
    badge.textContent = labelForKind(kind);
    badge.style.background = badgeBg(kind);
    badge.style.color = badgeColor(kind);

    const showDelete = !(kind === 'hazard' || kind === 'topEvent');
    footer.style.display = showDelete ? 'block' : 'none';

    if (activePropTab === 'risk') {
      body.innerHTML = renderRiskTab(sel);
      bindPropertyInputs();
      return;
    }

    const isBarrier = (kind === 'preventionBarrier' || kind === 'mitigationBarrier' || kind === 'escalationBarrier');
    const isThreat = kind === 'threat';
    const isConsequence = kind === 'consequence';
    const validated = isElementValidated(kind, item);
    const questions = VALIDATION_TESTS[kind] || [];
    const storedAnswers = item.validation?.answers || {};

    let html = '';
    html += `<div class="prop-meta"><span class="prop-meta-id" title="${esc(item.id)}">${esc(item.id)}</span></div>`;

    html += `
      <div class="prop-group">
        <label class="prop-label" for="propName">Name (validated)</label>
        <div class="prop-name-row">
          <input class="prop-input" id="propName" type="text" value="${escAttr(item.name || '')}" readonly title="Click Edit &amp; Validate to change name through the 5-question test" />
          <button type="button" class="btn-validate-inline ${validated ? '' : 'needs-val'}" id="btnValidateElement">
            ${validated ? 'Edit &amp; Re-test' : 'Validate (5Q)'}
          </button>
        </div>
        <div class="val-summary-card ${validated ? 'is-validated' : 'is-unvalidated'}">
          <div class="val-summary-head">
            <span class="val-summary-badge ${validated ? 'pass' : 'warn'}">
              ${validated ? '&#10003; Validated (5/5)' : '&#9888; Unvalidated'}
            </span>
          </div>
          <div class="val-summary-meta">
            ${validated
              ? `Passed all ${questions.length} ${esc(labelForKind(kind))} validation questions. Any rename requires re-validation.`
              : `This ${esc(labelForKind(kind))} has not passed all ${questions.length} validation questions yet. Click "Validate (5Q)" to test and confirm it.`}
          </div>
          <details class="val-summary-details">
            <summary>View ${questions.length} validation checks</summary>
            <ul class="val-summary-list">
              ${questions.map((q) => {
                const ans = storedAnswers[q.id];
                const ok = validated && ans === q.expected;
                return `<li class="${ok ? '' : 'is-missing'}">
                  <div>${esc(q.text)}</div>
                  <strong>${ans ? (ans === 'yes' ? 'Answered: Yes' : 'Answered: No') + (ok ? ' — Passed' : ' — Needs re-test') : 'Not answered yet'}</strong>
                </li>`;
              }).join('')}
            </ul>
          </details>
        </div>
      </div>`;

    if (isBarrier) {
      const cov = barrierCoverageWeakness([item]);
      html += `
        <div class="prop-row">
          <div class="prop-group">
            <label class="prop-label" for="propControlLevel">Hierarchy of controls</label>
            <select class="prop-select" id="propControlLevel">
              <option value="">Not assessed</option>
              ${CONTROL_LEVELS.map(c => `<option value="${escAttr(c.value)}" ${item.controlLevel === c.value ? 'selected' : ''}>${c.rank}. ${esc(c.label)}</option>`).join('')}
            </select>
            <div class="field-hint">${esc(CONTROL_LEVELS.find(c=>c.value===item.controlLevel)?.note || 'Elimination/Substitution are strongest; PPE is last line.')}</div>
          </div>
          <div class="prop-group">
            <label class="prop-label" for="propDependency">Barrier dependency</label>
            <select class="prop-select" id="propDependency">
              <option value="">Not assessed</option>
              ${CONTROL_DEPENDENCIES.map(d => `<option value="${escAttr(d)}" ${item.dependency === d ? 'selected' : ''}>${esc(d)}</option>`).join('')}
            </select>
            <div class="field-hint">Passive = works without action; Human-dependent = relies on people.</div>
          </div>
        </div>
        <div class="prop-row">
          <div class="prop-group">
            <label class="prop-label" for="propType">Barrier type</label>
            <select class="prop-select" id="propType">
              ${BARRIER_TYPES.map(t => `<option value="${escAttr(t)}" ${item.type === t ? 'selected' : ''}>${esc(t)}</option>`).join('')}
            </select>
          </div>
          <div class="prop-group">
            <label class="prop-label" for="propEffectiveness">Effectiveness</label>
            <select class="prop-select" id="propEffectiveness">
              ${EFFECTIVENESS.map(e => `<option value="${escAttr(e)}" ${item.effectiveness === e ? 'selected' : ''}>${esc(e)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="prop-row">
          <div class="prop-group">
            <label class="prop-label" for="propCriticality">Criticality</label>
            <select class="prop-select" id="propCriticality">
              ${CRITICALITY.map(c => `<option value="${escAttr(c)}" ${(item.criticality || 'Medium') === c ? 'selected' : ''}>${esc(c)}</option>`).join('')}
            </select>
          </div>
          <div class="prop-group">
            <label class="prop-label" for="propStatus">Status</label>
            <select class="prop-select" id="propStatus">
              ${STATUS.map(s => `<option value="${escAttr(s)}" ${(item.status || 'Existing') === s ? 'selected' : ''}>${esc(s)}</option>`).join('')}
            </select>
          </div>
        </div>
        <div class="prop-group">
          <label class="prop-label" for="propResponsible">Responsible</label>
          <input class="prop-input" id="propResponsible" type="text" value="${escAttr(item.responsible || '')}" placeholder="Owner / role / team" />
        </div>
        ${isWeakControlLevel(item.controlLevel) ? `<div class="callout callout-warn"><span class="callout-dot"></span><div class="callout-text"><strong>Weak control level:</strong> ${esc(item.controlLevel)} is low on the hierarchy. Prefer Elimination, Substitution, or Engineering where feasible, and do not rely on this barrier alone.</div></div>` : ''}`;
    }

    if (isThreat) {
      html += `
        <div class="prop-group">
          <label class="prop-label" for="propLikelihood">Initial likelihood (1-5)</label>
          <select class="prop-select" id="propLikelihood">
            ${[1,2,3,4,5].map(n => `<option value="${n}" ${Number(item.likelihood||3)===n ? 'selected' : ''}>${n} - ${likelihoodLabel(n)}</option>`).join('')}
          </select>
          <div class="field-hint">Used for the risk matrix / LOPA view.</div>
        </div>`;
    }

    if (isConsequence) {
      html += `
        <div class="prop-row">
          <div class="prop-group">
            <label class="prop-label" for="propSeverity">Severity (1-5)</label>
            <select class="prop-select" id="propSeverity">
              ${[1,2,3,4,5].map(n => `<option value="${n}" ${Number(item.severity||3)===n ? 'selected' : ''}>${n} - ${severityLabel(n)}</option>`).join('')}
            </select>
          </div>
          <div class="prop-group">
            <label class="prop-label" for="propRiskCategory">Category</label>
            <select class="prop-select" id="propRiskCategory">
              ${['Safety','Health','Environment','Asset','Reputation'].map(c => `<option value="${c}" ${(item.riskCategory||'Safety')===c?'selected':''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>`;
    }

    if (kind === 'hazard') {
      html += `
        <div class="prop-group">
          <label class="prop-label" for="propElimination">Elimination (hierarchy of controls)</label>
          <textarea class="prop-textarea" id="propElimination" placeholder="Can this hazard be removed entirely? If not feasible, state why.">${esc(item.eliminationNote || '')}</textarea>
        </div>
        <div class="prop-group">
          <label class="prop-label" for="propSubstitution">Substitution (hierarchy of controls)</label>
          <textarea class="prop-textarea" id="propSubstitution" placeholder="Can the hazard/activity be replaced with something less hazardous?">${esc(item.substitutionNote || '')}</textarea>
        </div>`;
    }

    html += `
      <div class="prop-group">
        <label class="prop-label" for="propDesc">Description</label>
        <textarea class="prop-textarea" id="propDesc" placeholder="Add a description...">${esc(item.description || '')}</textarea>
      </div>`;

    if (kind === 'threat' || kind === 'consequence') {
      const cov = barrierCoverageWeakness(item.barriers || []);
      const label = kind === 'threat' ? 'preventive' : 'recovery';
      if (cov.weak) {
        html += `<div class="callout callout-warn"><span class="callout-dot"></span><div class="callout-text"><strong>WEAK COVERAGE:</strong> This ${esc(kind)} has only Administrative/PPE (or unclassified/missing) ${label} barriers. ${esc(cov.reason)} Add Engineering, Substitution, or Elimination controls where feasible.</div></div>`;
      } else {
        html += `<div class="callout callout-ok"><span class="callout-dot"></span><div class="callout-text"><strong>Coverage:</strong> At least one ${label} barrier is above Administrative/PPE on the hierarchy.</div></div>`;
      }
    }
    html += `<div class="prop-divider"></div>`;
    html += contextInfo(sel);

    body.innerHTML = html;
    bindPropertyInputs();
  }

  function escAttr(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function badgeBg(kind) {
    const map = {
      hazard: '#fff6d6',
      topEvent: '#fff1d6',
      threat: '#eaf3fb',
      consequence: '#fdeeed',
      preventionBarrier: '#eef3f6',
      mitigationBarrier: '#f4f0f4',
      escalationFactor: '#fff8dd',
      escalationBarrier: '#f3f5f7'
    };
    return map[kind] || '#f0f3f6';
  }
  function badgeColor(kind) {
    const map = {
      hazard: '#8a6508',
      topEvent: '#a05e00',
      threat: '#2d6ea3',
      consequence: '#b44a3f',
      preventionBarrier: '#567084',
      mitigationBarrier: '#6e5e72',
      escalationFactor: '#8a6512',
      escalationBarrier: '#5f6f7e'
    };
    return map[kind] || '#6b7c8f';
  }

  function contextInfo(sel) {
    const kind = sel.kind;
    let lines = [];
    if (kind === 'hazard') {
      lines.push('<strong>Hazard</strong> is the source of potential harm. It frames the bowtie. Note Elimination/Substitution options before relying on barriers.');
    } else if (kind === 'topEvent') {
      lines.push('<strong>Top Event</strong> is the moment control is lost (not yet the final outcome).');
    } else if (kind === 'threat') {
      const n = sel.item.barriers.length;
      lines.push(`<strong>Threat</strong> on the left side. It has <strong>${n}</strong> prevention barrier${n === 1 ? '' : 's'}.`);
      lines.push('Select this threat and click "Prevention barrier" in the palette to add a control.');
    } else if (kind === 'consequence') {
      const n = sel.item.barriers.length;
      lines.push(`<strong>Consequence</strong> on the right side. It has <strong>${n}</strong> mitigation barrier${n === 1 ? '' : 's'}.`);
      lines.push('Select this consequence and click "Mitigation barrier" to add a recovery control.');
    } else if (kind === 'preventionBarrier') {
      const t = findThreat(sel.threatId);
      const n = sel.item.escalationFactors.length;
      lines.push(`Prevention barrier on threat: <strong>${esc(t ? t.name : 'Unknown')}</strong>.`);
      lines.push(`Escalation factors: <strong>${n}</strong>. Select this barrier and use the palette to add one.`);
    } else if (kind === 'mitigationBarrier') {
      const c = findConsequence(sel.consequenceId);
      const n = sel.item.escalationFactors.length;
      lines.push(`Mitigation barrier on consequence: <strong>${esc(c ? c.name : 'Unknown')}</strong>.`);
      lines.push(`Escalation factors: <strong>${n}</strong>. Select this barrier and use the palette to add one.`);
    } else if (kind === 'escalationFactor') {
      const n = sel.item.barriers.length;
      const side = sel.ownerSide === 'threat' ? 'prevention' : 'mitigation';
      lines.push(`Escalation factor weakening a <strong>${side}</strong> barrier.`);
      lines.push(`Escalation barriers: <strong>${n}</strong>. Select this factor and click "Escalation barrier" to add one.`);
    } else if (kind === 'escalationBarrier') {
      lines.push(`Escalation barrier controlling: <strong>${esc(sel.factor ? sel.factor.name : 'Unknown')}</strong>.`);
    }
    return `<div class="prop-note">${lines.join('<br>')}</div>`;
  }

  function bindPropertyInputs() {
    const btnValidate = document.getElementById('btnValidateElement');
    const desc = document.getElementById('propDesc');
    const type = document.getElementById('propType');
    const eff = document.getElementById('propEffectiveness');
    const criticality = document.getElementById('propCriticality');
    const responsible = document.getElementById('propResponsible');
    const status = document.getElementById('propStatus');
    const likelihood = document.getElementById('propLikelihood');
    const severity = document.getElementById('propSeverity');
    const riskCategory = document.getElementById('propRiskCategory');

    const bindText = (el, field) => {
      if (!el) return;
      el.addEventListener('input', (e) => updateSelectedField(field, e.target.value, { commit: false }));
      el.addEventListener('change', (e) => updateSelectedField(field, e.target.value, { commit: true }));
    };
    const elim = document.getElementById('propElimination');
    const subst = document.getElementById('propSubstitution');
    bindText(elim, 'eliminationNote');
    bindText(subst, 'substitutionNote');
    const controlLevel = document.getElementById('propControlLevel');
    const dependency = document.getElementById('propDependency');
    const bindSelect = (el, field, coerce) => {
      if (!el) return;
      el.addEventListener('change', (e) => {
        const v = coerce ? coerce(e.target.value) : e.target.value;
        updateSelectedField(field, v, { commit: true });
      });
    };
    bindSelect(controlLevel, 'controlLevel');
    bindSelect(dependency, 'dependency');

    if (btnValidate) {
      btnValidate.addEventListener('click', () => {
        const sel = findSelected();
        if (!sel) return;
        openValidationDialog({ mode: 'edit', kind: sel.kind, targetId: sel.item.id });
      });
    }

    bindText(desc, 'description');
    bindText(responsible, 'responsible');
    bindSelect(type, 'type');
    bindSelect(eff, 'effectiveness');
    bindSelect(criticality, 'criticality');
    bindSelect(status, 'status');
    bindSelect(riskCategory, 'riskCategory');
    bindSelect(likelihood, 'likelihood', (v) => parseInt(v, 10));
    bindSelect(severity, 'severity', (v) => parseInt(v, 10));
  }

  function updateSelectedField(field, value, opts = {}) {
    const sel = findSelected();
    if (!sel) return;
    sel.item[field] = value;
    // Keep hazard-group master in sync when editing a grouped hazard.
    if (sel.kind === 'hazard') syncHazardToGroup(state);
    normalizeDiagram(state);

    // Update diagram labels live without losing focus: do a targeted re-render of SVG only.
    renderDiagram();
    renderDiagramSelector(); // group label may change when hazard name changes
    renderOverview();
    if (opts.commit) pushHistory();
  }

  function likelihoodLabel(n) {
    return ({1:'Rare',2:'Unlikely',3:'Possible',4:'Likely',5:'Almost certain'})[n] || 'Possible';
  }
  function severityLabel(n) {
    return ({1:'Minor',2:'Moderate',3:'Major',4:'Severe',5:'Catastrophic'})[n] || 'Major';
  }
  function riskScore(likelihood, severity) {
    return clamp(Number(likelihood)||1,1,5) * clamp(Number(severity)||1,1,5);
  }
  function riskBand(score) {
    if (score >= 15) return { label: 'High', cls: 'pill-red', cell: 'rm-ext' };
    if (score >= 8) return { label: 'Medium', cls: 'pill-amber', cell: 'rm-high' };
    if (score >= 4) return { label: 'Low', cls: 'pill-green', cell: 'rm-med' };
    return { label: 'Very low', cls: 'pill-green', cell: 'rm-low' };
  }
  function armsLevelClass(level) {
    if (level === 'Low') return 'arms-low';
    if (level === 'Medium') return 'arms-medium';
    if (level === 'High') return 'arms-high';
    return 'arms-veryhigh';
  }

  function armsCell(s, p, opts = {}) {
    const cell = ARMS_MATRIX[s][p-1];
    const { selectedS = null, selectedP = null } = opts;
    const sel = (selectedS === s && selectedP === p) ? ' arms-selected' : '';
    const tip = [
      `Severity: ${s} — ${ARMS_SEVERITY[s].name}`,
      `Probability: ${p} — ${ARMS_PROBABILITY[p].name} (${ARMS_PROBABILITY[p].pct})`,
      `ARMS score: ${cell.score}`,
      `Risk level: ${cell.level}`,
      `Tolerability: ${TOLERABILITY[cell.level].tolerability}`,
      `Investigation: ${TOLERABILITY[cell.level].investigation}`
    ].join('\n');
    return `<td class="${armsLevelClass(cell.level)}${sel}" data-matrix-tip="${escAttr(tip)}">
      <span class="arms-score">${cell.score}</span>
      <span class="arms-level">${esc(cell.level)}</span>
    </td>`;
  }

  function armsMatrixHtml(opts = {}) {
    const { selectedS = null, selectedP = null } = opts;
    let html = `<div class="prop-group">
      <div class="prop-label">Risk Matrix — ARMS Updated 5×5 (V2.6)</div>
      <div class="field-hint" style="margin-bottom:8px;">Hover any cell for severity, probability, ARMS score and tolerability. Source: Proposed Matrices.xlsx → “ARMS Updated 5x5 (V2.6)”.</div>
      <div class="arms-matrix-wrap">
        <table class="arms-matrix">
          <thead>
            <tr>
              <th class="corner" data-matrix-tip="Severity ↓ / Probability →">Severity / Probability</th>
              ${[1,2,3,4,5].map(p => `<th data-matrix-tip="${escAttr(ARMS_PROBABILITY[p].name + ' (' + p + ') — ' + ARMS_PROBABILITY[p].pct + '. ' + ARMS_PROBABILITY[p].desc)}">${esc(ARMS_PROBABILITY[p].name)}<br>(${p})</th>`).join('')}
            </tr>
          </thead>
          <tbody>
            ${[5,4,3,2,1].map(s => `
              <tr>
                <th data-matrix-tip="${escAttr(s + ' — ' + ARMS_SEVERITY[s].name + '. ' + ARMS_SEVERITY[s].desc)}">${esc(ARMS_SEVERITY[s].name)}<br>(${s})</th>
                ${[1,2,3,4,5].map(p => armsCell(s,p,{selectedS,selectedP})).join('')}
              </tr>`).join('')}
          </tbody>
        </table>
      </div>
      <div class="arms-axis-label">
        <strong>Probability of Undesired Outcome.</strong> Quantitative guide: ${ARMS_PROBABILITY[1].pct} · ${ARMS_PROBABILITY[2].pct} · ${ARMS_PROBABILITY[3].pct} · ${ARMS_PROBABILITY[4].pct} · ${ARMS_PROBABILITY[5].pct}.
      </div>
    </div>`;
    return html;
  }

  function tolerabilityTableHtml(selectedLevel = null) {
    let html = `<div class="prop-group">
      <div class="prop-label">Tolerability Table (V1.2)</div>
      <table class="tolerability-table">
        <thead><tr><th>Risk Level</th><th>Tolerability</th><th>Investigation</th><th>Output</th><th>Risk Acceptance</th><th>Risk Management</th></tr></thead>
        <tbody>
          ${['Low','Medium','High','Very High'].map(level => {
            const t = TOLERABILITY[level];
            const sel = selectedLevel === level ? ' style="outline:2px solid #1f6feb; outline-offset:-2px; background:#eef5ff;"' : '';
            return `<tr${sel}>
              <td><strong>${esc(level)}</strong></td>
              <td>${esc(t.tolerability)}</td>
              <td>${esc(t.investigation)}</td>
              <td>${esc(t.output)}</td>
              <td>${esc(t.riskAcceptance)}</td>
              <td>${esc(t.riskManagement)}</td>
            </tr>`;
          }).join('')}
        </tbody>
      </table>
    </div>`;
    return html;
  }

  function armsRiskForThreatConsequence(lh, sev) {
    const cell = ARMS_MATRIX[clamp(sev,1,5)][clamp(lh,1,5)-1];
    return cell;
  }

  function effectivenessPill(eff) {
    if (eff === 'Effective') return '<span class="pill pill-green">Effective</span>';
    if (eff === 'Partially effective') return '<span class="pill pill-amber">Partially effective</span>';
    if (eff === 'Ineffective') return '<span class="pill pill-red">Ineffective</span>';
    return '<span class="pill pill-gray">Not assessed</span>';
  }

  function renderRiskTab(sel) {
    const item = sel.item;
    const kind = sel.kind;
    let html = '';
    html += `<div class="prop-meta"><span class="prop-meta-id" title="${esc(item.id)}">${esc(item.id)}</span></div>`;

    if (kind === 'threat') {
      const lh = clamp(Number(item.likelihood)||3,1,5);
      html += `<div class="prop-group">
        <label class="prop-label" for="propLikelihood">Probability of undesired outcome (1–5)</label>
        <select class="prop-select" id="propLikelihood">
          ${[1,2,3,4,5].map(n => `<option value="${n}" ${lh===n?'selected':''}>${n} — ${ARMS_PROBABILITY[n].name} (${ARMS_PROBABILITY[n].pct})</option>`).join('')}
        </select>
        <div class="field-hint">Hover the label for the ARMS barrier-effectiveness description.</div>
      </div>`;
      html += `<div class="prop-note"><strong>LOPA view.</strong> The ARMS matrix rates risk using <strong>probability of the undesired outcome</strong> and <strong>severity of the most credible outcome</strong>. Probability is guided by the effectiveness of remaining barriers.</div>`;
      html += `<div class="prop-divider"></div>`;
      if (state.consequences.length === 0) {
        html += `<div class="field-hint">No consequences yet. Add consequences to evaluate risk.</div>`;
      } else {
        html += `<div class="prop-label">Risk per consequence</div><div class="field-hint" style="margin-bottom:6px;">Click a consequence to activate its branch on the diagram.</div>`;
        state.consequences.forEach(c => {
          const sev = clamp(Number(c.severity)||3,1,5);
          const cell = armsRiskForThreatConsequence(lh, sev);
          const calc = calculatePathRisk(item, c);
          html += `
            <div class="risk-box risk-box-clickable" data-activate-kind="consequence" data-activate-id="${escAttr(c.id)}" title="Select this consequence on the diagram" style="margin-bottom:8px;">
              <div class="risk-box-label">${esc(c.name)} — ${esc(c.riskCategory || 'Safety')}</div>
              <div class="risk-box-value">${cell.score} <span class="arms-level ${armsLevelClass(cell.level)} pill" style="margin-left:6px;">${esc(cell.level)}</span></div>
              <div class="field-hint">Severity ${sev} (${esc(ARMS_SEVERITY[sev].name)}) × Probability ${lh} (${esc(ARMS_PROBABILITY[lh].name)})</div>
              <details style="margin-top:8px;"><summary style="cursor:pointer;font-size:10px;color:#1f5fbf;font-weight:600;">Show risk calculation</summary>${riskBreakdownHtml(calc)}</details>
            </div>`;
        });
      }
      html += armsMatrixHtml({ selectedP: lh });
      html += tolerabilityTableHtml();
      return html;
    }

    if (kind === 'consequence') {
      const sev = clamp(Number(item.severity)||3,1,5);
      html += `
        <div class="prop-row">
          <div class="prop-group">
            <label class="prop-label" for="propSeverity">Severity (1–5)</label>
            <select class="prop-select" id="propSeverity">
              ${[1,2,3,4,5].map(n => `<option value="${n}" ${sev===n?'selected':''}>${n} — ${ARMS_SEVERITY[n].name}</option>`).join('')}
            </select>
          </div>
          <div class="prop-group">
            <label class="prop-label" for="propRiskCategory">Category</label>
            <select class="prop-select" id="propRiskCategory">
              ${['Safety','Health','Environment','Asset','Reputation'].map(c => `<option value="${c}" ${(item.riskCategory||'Safety')===c?'selected':''}>${c}</option>`).join('')}
            </select>
          </div>
        </div>`;
      html += `<div class="prop-note"><strong>ARMS severity.</strong> ${esc(ARMS_SEVERITY[sev].desc)}</div>`;
      html += `<div class="prop-divider"></div>`;
      if (state.threats.length === 0) {
        html += `<div class="field-hint">No threats yet. Add threats to evaluate risk.</div>`;
      } else {
        html += `<div class="prop-label">Risk per threat</div><div class="field-hint" style="margin-bottom:6px;">Click a threat to activate its branch on the diagram.</div>`;
        state.threats.forEach(t => {
          const lh = clamp(Number(t.likelihood)||3,1,5);
          const cell = armsRiskForThreatConsequence(lh, sev);
          const calc = calculatePathRisk(t, item);
          html += `
            <div class="risk-box risk-box-clickable" data-activate-kind="threat" data-activate-id="${escAttr(t.id)}" title="Select this threat on the diagram" style="margin-bottom:8px;">
              <div class="risk-box-label">${esc(t.name)}</div>
              <div class="risk-box-value">${cell.score} <span class="arms-level ${armsLevelClass(cell.level)} pill" style="margin-left:6px;">${esc(cell.level)}</span></div>
              <div class="field-hint">Probability ${lh} (${esc(ARMS_PROBABILITY[lh].name)}) × Severity ${sev} (${esc(ARMS_SEVERITY[sev].name)})</div>
              <details style="margin-top:8px;"><summary style="cursor:pointer;font-size:10px;color:#1f5fbf;font-weight:600;">Show risk calculation</summary>${riskBreakdownHtml(calc)}</details>
            </div>`;
        });
      }
      html += armsMatrixHtml({ selectedS: sev });
      html += tolerabilityTableHtml();
      return html;
    }

    if (kind === 'preventionBarrier' || kind === 'mitigationBarrier' || kind === 'escalationBarrier') {
      const scoreInfo = barrierScore(item);
      html += `
        <div class="prop-group">
          <label class="prop-label">Barrier effectiveness</label>
          <div>${effectivenessPill(item.effectiveness)}</div>
        </div>
        <div class="risk-summary">
          <div class="risk-box"><div class="risk-box-label">Criticality</div><div class="risk-box-value">${esc(item.criticality || 'Medium')}</div></div>
          <div class="risk-box"><div class="risk-box-label">Status</div><div class="risk-box-value">${esc(item.status || 'Existing')}</div></div>
        </div>
        <div class="prop-divider"></div>
        <div class="prop-note"><strong>Barrier quality note.</strong> ${esc(scoreInfo.note)}</div>
        <div class="prop-note"><strong>ARMS link.</strong> Barrier effectiveness guides the probability axis: highly effective barriers → Extremely Improbable; ineffective/absent barriers → Extremely Probable.</div>`;
      html += armsMatrixHtml();
      return html;
    }

    html += `<div class="prop-note"><strong>Risk / LOPA</strong> details are available for threats, consequences, and barriers. Select one of those elements to see the ARMS matrix and tolerability.</div>`;
    return html;
  }

  function barrierScore(b) {
    const eff = b.effectiveness;
    if (eff === 'Effective') return { score: 3, note: 'Barrier is marked effective. Confirm performance standards and testing.' };
    if (eff === 'Partially effective') return { score: 2, note: 'Barrier is partially effective. Review gaps, escalation factors, and maintenance.' };
    if (eff === 'Ineffective') return { score: 1, note: 'Barrier is ineffective. Treat as degraded/missing and define an action.' };
    return { score: 0, note: 'Barrier effectiveness not assessed. Assess and assign an owner.' };
  }

  // ------------------------------------------------------------
  // Risk calculation (inspired by device-checker breakdown visual)
  // ------------------------------------------------------------
  function calcBarrierDelta(b) {
    if (!b) return { s:0,p:0,bar:0,note:'No barrier.' };
    const missing = b.status === 'Missing';
    const eff = b.effectiveness;
    if (missing || eff === 'Ineffective') return { s:0,p:1,bar:-1,note: missing ? 'Missing barrier: no protection.' : 'Ineffective barrier: treat as degraded.' };
    if (eff === 'Partially effective') return { s:0,p:0,bar:0,note:'Partially effective: limited credit.' };
    if (eff === 'Effective') return { s:0,p:-1,bar:1,note:'Effective barrier reduces probability / strengthens controls.' };
    return { s:0,p:0,bar:-1,note:'Not assessed: no credit taken.' };
  }

  function calcMitigationDelta(b) {
    if (!b) return { s:0,p:0,bar:0,note:'No barrier.' };
    const missing = b.status === 'Missing';
    const eff = b.effectiveness;
    if (missing || eff === 'Ineffective') return { s:1,p:0,bar:-1,note: missing ? 'Missing recovery barrier.' : 'Ineffective recovery barrier.' };
    if (eff === 'Partially effective') return { s:0,p:0,bar:0,note:'Partially effective: limited severity reduction.' };
    if (eff === 'Effective') return { s:-1,p:0,bar:1,note:'Effective barrier limits consequence severity.' };
    return { s:0,p:0,bar:-1,note:'Not assessed: no credit taken.' };
  }

  function calculatePathRisk(threat, consequence) {
    const baseS = clamp(Number(consequence?.severity)||3,1,5);
    const baseP = clamp(Number(threat?.likelihood)||3,1,5);
    let S = baseS, P = baseP, B = 3;
    const factors = [];
    factors.push({ key:'base', category:'Base', label:`Base: ${threat?.name||'Threat'} → ${consequence?.name||'Consequence'}`, s:baseS, p:baseP, b:0, note:`Starting point (severity ${baseS}, probability ${baseP}).` });

    for (const b of (threat?.barriers||[])) {
      const d = calcBarrierDelta(b);
      S += d.s; P += d.p; B += d.bar;
      factors.push({ key:b.id, category:'Prevention', label:`Prevention: ${b.name}`, s:d.s, p:d.p, b:d.bar, note:d.note + (b.controlLevel?` [${b.controlLevel}${b.dependency?'/'+b.dependency:''}]`: '') });
      for (const ef of (b.escalationFactors||[])) {
        S += 0; P += 1; B += -1;
        factors.push({ key:ef.id, category:'Escalation', label:`Escalation factor: ${ef.name}`, s:0, p:1, b:-1, note:'Degrades barrier; increases likelihood / weakens controls.' });
        for (const eb of (ef.barriers||[])) {
          const ed = calcBarrierDelta(eb);
          P += ed.p; B += ed.bar; S += ed.s;
          factors.push({ key:eb.id, category:'Escalation barrier', label:`Escalation barrier: ${eb.name}`, s:ed.s, p:ed.p, b:ed.bar, note:ed.note });
        }
      }
    }

    // clamp scenario before mitigation (same principle as device checker)
    S = clamp(S,1,5); P = clamp(P,1,5); B = clamp(B,1,5);

    for (const b of (consequence?.barriers||[])) {
      const d = calcMitigationDelta(b);
      S += d.s; P += d.p; B += d.bar;
      factors.push({ key:b.id, category:'Mitigation', label:`Recovery: ${b.name}`, s:d.s, p:d.p, b:d.bar, note:d.note + (b.controlLevel?` [${b.controlLevel}${b.dependency?'/'+b.dependency:''}]`: '') });
      for (const ef of (b.escalationFactors||[])) {
        S += 1; P += 0; B += -1;
        factors.push({ key:ef.id, category:'Escalation', label:`Escalation factor: ${ef.name}`, s:1, p:0, b:-1, note:'Degrades recovery barrier; increases severity / weakens controls.' });
        for (const eb of (ef.barriers||[])) {
          const ed = calcMitigationDelta(eb);
          S += ed.s; P += ed.p; B += ed.bar;
          factors.push({ key:eb.id, category:'Escalation barrier', label:`Escalation barrier: ${eb.name}`, s:ed.s, p:ed.p, b:ed.bar, note:ed.note });
        }
      }
    }

    S = clamp(S,1,5); P = clamp(P,1,5); B = clamp(B,1,5);
    const cell = armsRiskForThreatConsequence(P, S);
    const tol = TOLERABILITY[cell.level] || {};
    return { S, P, B, score: cell.score, level: cell.level, tolerability: tol.tolerability || '', actions: tol.output || '', factors };
  }

  function riskBreakdownHtml(calc) {
    const row = (f, cls='') => {
      const d = (v, goodWhenNeg=true) => {
        if (!v) return '<span style="color:#94a3b8">·</span>';
        const good = goodWhenNeg ? v < 0 : v > 0;
        const color = good ? '#16a34a' : '#dc2626';
        return `<span style="color:${color};font-weight:600">${v>0?'+':''}${v}</span>`;
      };
      const bCls = f.category==='Base' ? 'font-weight:600;color:#1e40af' : f.category==='Mitigation' ? 'color:#166534' : f.category==='Escalation' ? 'color:#92400e' : '';
      return `<tr class="${cls}">
        <td style="padding:6px 6px;vertical-align:top;"><div style="${bCls}">${esc(f.label)}</div>${f.note?`<div style="font-size:10px;color:#6b7c8f;margin-top:2px;line-height:1.35">${esc(f.note)}</div>`:''}</td>
        <td style="padding:6px 4px;text-align:center">${d(f.s,true)}</td>
        <td style="padding:6px 4px;text-align:center">${d(f.p,true)}</td>
        <td style="padding:6px 4px;text-align:center">${d(f.b,false)}</td>
      </tr>`;
    };
    return `
      <div class="prop-divider"></div>
      <div class="prop-label">Risk calculation breakdown</div>
      <div class="risk-breakdown-wrap">
        <table class="risk-breakdown-table">
          <thead><tr><th style="text-align:left">Factor</th><th>S</th><th>P</th><th>B</th></tr></thead>
          <tbody>${calc.factors.map(f=>row(f)).join('')}</tbody>
          <tfoot><tr>
            <td style="padding:8px 6px;font-weight:700">Result</td>
            <td style="padding:8px 4px;text-align:center;font-weight:700">${calc.S}</td>
            <td style="padding:8px 4px;text-align:center;font-weight:700">${calc.P}</td>
            <td style="padding:8px 4px;text-align:center;font-weight:700">${calc.B}</td>
          </tr></tfoot>
        </table>
        <div class="risk-breakdown-foot">S = severity, P = probability, B = barrier effectiveness (higher is better). Indicative calculation: prevention barriers reduce P / increase B; recovery barriers reduce S; escalation factors degrade. Final score uses ARMS 5×5 (V2.6).</div>
      </div>
      <div class="risk-summary" style="margin-top:10px;">
        <div class="risk-box"><div class="risk-box-label">Calculated score</div><div class="risk-box-value">${calc.score} <span class="pill ${calc.level==='Low'?'pill-green':calc.level==='Medium'?'pill-amber':'pill-red'}" style="margin-left:6px">${esc(calc.level)}</span></div></div>
        <div class="risk-box"><div class="risk-box-label">Tolerability</div><div class="risk-box-value" style="font-size:13px">${esc(calc.tolerability || '-')}</div><div class="field-hint">${esc(calc.actions || '')}</div></div>
      </div>`;
  }

  function riskMatrixHtml(selectedLikelihood, selectedSeverity) {
    // 5x5 matrix (Likelihood rows 5..1, Severity cols 1..5)
    const cols = [1,2,3,4,5];
    const rows = [5,4,3,2,1];
    let html = `<div class="prop-divider"></div><div class="prop-label">Risk matrix (5×5)</div>`;
    html += `<div class="risk-matrix">`;
    html += `<div class="rm-cell rm-label">L \\ S</div>`;
    cols.forEach(c => { html += `<div class="rm-cell rm-label">S${c}</div>`; });
    rows.forEach(r => {
      html += `<div class="rm-cell rm-label">L${r}</div>`;
      cols.forEach(c => {
        const score = r*c;
        const band = riskBand(score);
        const sel = (selectedLikelihood === r && selectedSeverity === c) ? ' rm-selected' : '';
        const dim = (selectedLikelihood && selectedLikelihood !== r) || (selectedSeverity && selectedSeverity !== c) ? ' style="opacity:.55"' : '';
        html += `<div class="rm-cell ${band.cell}${sel}"${dim} title="L${r} x S${c} = ${score}">${score}</div>`;
      });
    });
    html += `</div>`;
    html += `<div class="field-hint" style="margin-top:8px;">Green = low, amber = medium, orange/red = high. Selected row/column is highlighted.</div>`;
    return html;
  }

  // ------------------------------------------------------------
  // Report
  // ------------------------------------------------------------
  function openReport() {
    renderReport();
    document.getElementById('reportModal').classList.add('show');
    document.getElementById('reportModal').setAttribute('aria-hidden', 'false');
  }
  function closeReport() {
    const m = document.getElementById('reportModal');
    if (!m) return;
    m.classList.remove('show');
    m.setAttribute('aria-hidden', 'true');
  }

  function renderRiskRegister() {
    const el = document.getElementById('registerView');
    if (!el) return;

    const groups = project.hazardGroups || [];
    const grouped = new Map();
    const ungrouped = [];
    for (const d of (project.diagrams || [])) {
      if (d.groupId && getHazardGroup(d.groupId)) {
        if (!grouped.has(d.groupId)) grouped.set(d.groupId, []);
        grouped.get(d.groupId).push(d);
      } else {
        ungrouped.push(d);
      }
    }

    const rows = [];
    const addDiagramRows = (d, hazardLabel, groupId) => {
      const hz = d.hazard?.name || hazardLabel || 'Hazard';
      const te = d.topEvent?.name || d.name || 'Top event';
      const threats = d.threats || [];
      const consequences = d.consequences || [];
      if (threats.length === 0 && consequences.length === 0) {
        rows.push({ groupId, hazard: hz, diagramId: d.id, topEvent: te, threat: '—', consequence: '—', s: null, p: null, score: null, level: null, tolerability: '', prevention: [], mitigation: [], weak: false, empty: true });
        return;
      }
      const cons = consequences.length ? consequences : [null];
      const thrs = threats.length ? threats : [null];
      for (const t of thrs) {
        for (const c of cons) {
          const s = c ? clamp(Number(c.severity)||3,1,5) : null;
          const p = t ? clamp(Number(t.likelihood)||3,1,5) : null;
          const risk = (s != null && p != null) ? armsRiskForThreatConsequence(p, s) : null;
          const tol = risk ? (TOLERABILITY[risk.level] || {}) : null;
          const prev = t ? (t.barriers||[]) : [];
          const mit = c ? (c.barriers||[]) : [];
          const weakPrev = t ? barrierCoverageWeakness(t.barriers).weak : false;
          const weakMit = c ? barrierCoverageWeakness(c.barriers).weak : false;
          rows.push({
            groupId,
            hazard: hz,
            diagramId: d.id,
            topEvent: te,
            threat: t ? t.name : '—',
            threatId: t ? t.id : null,
            consequence: c ? c.name : '—',
            consequenceId: c ? c.id : null,
            s, p,
            score: risk ? risk.score : null,
            level: risk ? risk.level : null,
            tolerability: tol ? (tol.tolerability || '') : '',
            action: tol ? (tol.output || '') : '',
            prevention: prev,
            mitigation: mit,
            weak: weakPrev || weakMit
          });
        }
      }
    };

    for (const g of groups) {
      const ds = grouped.get(g.id) || [];
      for (const d of ds) addDiagramRows(d, g.hazard?.name || g.name, g.id);
    }
    for (const d of ungrouped) addDiagramRows(d, d.hazard?.name || 'Ungrouped', null);

    const total = rows.length;
    const high = rows.filter(r => r.level === 'High' || r.level === 'Very high' || r.level === 'Very High').length;
    const weak = rows.filter(r => r.weak).length;
    const open = rows.filter(r => (r.prevention||[]).some(b => b.status === 'Missing' || b.status === 'Planned') || (r.mitigation||[]).some(b => b.status === 'Missing' || b.status === 'Planned')).length;

    const levelPill = (level) => {
      if (!level) return '<span class="field-hint">—</span>';
      const cls = level === 'Low' ? 'pill-green' : level === 'Medium' ? 'pill-amber' : 'pill-red';
      return `<span class="pill ${cls}">${esc(level)}</span>`;
    };

    const barrierSummary = (list) => {
      if (!list || list.length === 0) return '<span class="pill pill-red">None</span>';
      return `<span class="rr-barriers" title="${escAttr(list.map(b=>b.name).join(', '))}">${list.length} barrier${list.length===1?'':'s'}</span>`;
    };

    const bodyRows = rows.map((r) => {
      const isCurrent = r.diagramId === state.id;
      const riskCell = (r.score != null) ? `<strong>${r.score}</strong> ${levelPill(r.level)}` : '<span class="field-hint">—</span>';
      return `<tr class="${isCurrent ? 'rr-current' : ''}">
        <td><div class="rr-hazard">${esc(r.hazard)}</div></td>
        <td><button type="button" class="rr-link" data-rr-diagram="${escAttr(r.diagramId)}" data-rr-kind="${r.threatId ? 'threat' : 'topEvent'}" data-rr-id="${escAttr(r.threatId || '')}">${esc(r.topEvent)}</button></td>
        <td>${r.threatId ? `<button type="button" class="rr-link" data-rr-diagram="${escAttr(r.diagramId)}" data-rr-kind="threat" data-rr-id="${escAttr(r.threatId)}">${esc(r.threat)}</button>` : esc(r.threat)}</td>
        <td>${r.consequenceId ? `<button type="button" class="rr-link" data-rr-diagram="${escAttr(r.diagramId)}" data-rr-kind="consequence" data-rr-id="${escAttr(r.consequenceId)}">${esc(r.consequence)}</button>` : esc(r.consequence)}</td>
        <td class="rr-num">${r.s ?? '—'}</td>
        <td class="rr-num">${r.p ?? '—'}</td>
        <td>${riskCell}</td>
        <td>${esc(r.tolerability || '—')}</td>
        <td>${barrierSummary(r.prevention)}</td>
        <td>${barrierSummary(r.mitigation)}</td>
        <td>${r.weak ? '<span class="pill pill-red">Yes</span>' : '<span class="pill pill-green">No</span>'}</td>
      </tr>`;
    }).join('');

    el.innerHTML = `
      <div class="rr-wrap">
        <div class="rr-header">
          <div>
            <div class="rr-title">Risk Register</div>
            <div class="rr-sub">Project-wide register of bowtie risk paths (threat × consequence), grouped by shared hazard / top event.</div>
          </div>
          <div class="rr-actions">
            <button type="button" class="btn btn-ghost" id="btnRiskRegisterReport">Open report</button>
          </div>
        </div>
        <div class="rr-kpis">
          <div class="rr-kpi"><div class="rr-kpi-value">${total}</div><div class="rr-kpi-label">Risk rows</div></div>
          <div class="rr-kpi"><div class="rr-kpi-value" style="color:${high ? '#b83d2f' : '#216842'}">${high}</div><div class="rr-kpi-label">High / Very high</div></div>
          <div class="rr-kpi"><div class="rr-kpi-value" style="color:${weak ? '#c2410c' : '#216842'}">${weak}</div><div class="rr-kpi-label">Weak-coverage rows</div></div>
          <div class="rr-kpi"><div class="rr-kpi-value">${open}</div><div class="rr-kpi-label">Rows with planned/missing barriers</div></div>
          <div class="rr-kpi"><div class="rr-kpi-value">${(project.diagrams||[]).length}</div><div class="rr-kpi-label">Bowties</div></div>
        </div>
        <div class="rr-table-wrap">
          <table class="rr-table">
            <thead>
              <tr>
                <th>Hazard</th>
                <th>Top event (bowtie)</th>
                <th>Threat</th>
                <th>Consequence</th>
                <th>S</th>
                <th>P</th>
                <th>Risk (ARMS)</th>
                <th>Tolerability</th>
                <th>Prevention</th>
                <th>Mitigation</th>
                <th>Gap</th>
              </tr>
            </thead>
            <tbody>
              ${bodyRows || '<tr><td colspan="11" class="field-hint">No risk rows yet. Add threats and consequences to bowties.</td></tr>'}
            </tbody>
          </table>
        </div>
      </div>`;
  }

  function renderReport() {
    const body = document.getElementById('reportBody');
    const subtitle = document.getElementById('reportSubtitle');
    subtitle.textContent = `${project.name || 'Project'} — ${state.name || 'Diagram'}`;

    const allBarriers = [];
    for (const t of state.threats) for (const b of t.barriers) { allBarriers.push({ ...b, side: 'Prevention', parent: t.name }); for (const ef of b.escalationFactors) for (const eb of ef.barriers) allBarriers.push({ ...eb, side: 'Escalation', parent: ef.name }); }
    for (const c of state.consequences) for (const b of c.barriers) { allBarriers.push({ ...b, side: 'Mitigation', parent: c.name }); for (const ef of b.escalationFactors) for (const eb of ef.barriers) allBarriers.push({ ...eb, side: 'Escalation', parent: ef.name }); }

    const counts = {
      threats: state.threats.length,
      consequences: state.consequences.length,
      barriers: allBarriers.length,
      effective: allBarriers.filter(b => b.effectiveness === 'Effective').length,
      partial: allBarriers.filter(b => b.effectiveness === 'Partially effective').length,
      ineffective: allBarriers.filter(b => b.effectiveness === 'Ineffective' || b.effectiveness === 'Not assessed').length,
    };

    const valStats = countValidationStatus();
    const activeGroup = state.groupId ? getHazardGroup(state.groupId) : null;
    const activeGroupSize = activeGroup ? diagramsInGroup(activeGroup.id).length : 0;
    let html = '';
    html += `
      <div class="report-section">
        <h3>Diagram summary</h3>
        <div class="report-meta">
          <div class="report-meta-label">Project</div><div class="report-meta-value">${esc(project.name || 'Bowtie Project')}</div>
          <div class="report-meta-label">Diagram</div><div class="report-meta-value">${esc(state.name || '')}</div>
          ${activeGroup ? `<div class="report-meta-label">Hazard group</div><div class="report-meta-value">${esc(activeGroup.hazard?.name || activeGroup.name || '')} <span class="pill pill-blue">${activeGroupSize} top event${activeGroupSize===1?'':'s'}</span></div>` : ''}
          <div class="report-meta-label">Hazard</div><div class="report-meta-value">${esc(state.hazard.name || '')} ${isElementValidated('hazard', state.hazard) ? '<span class="pill pill-green">Validated 5/5</span>' : '<span class="pill pill-amber">Unvalidated</span>'}</div>
          <div class="report-meta-label">Top event</div><div class="report-meta-value">${esc(state.topEvent.name || '')} ${isElementValidated('topEvent', state.topEvent) ? '<span class="pill pill-green">Validated 5/5</span>' : '<span class="pill pill-amber">Unvalidated</span>'}</div>
          <div class="report-meta-label">Validation</div><div class="report-meta-value"><strong>${valStats.validated} / ${valStats.total}</strong> elements passed 5-question check</div>
          <div class="report-meta-label">Generated</div><div class="report-meta-value">${esc(new Date().toLocaleString())}</div>
        </div>
      </div>`;

    // Hazard-group risk register (several bowties can share one hazard with different top events)
    const diagramRiskSummary = (d) => {
      let maxScore = 0;
      let maxLevel = 'Low';
      let pairCount = 0;
      for (const t of (d.threats || [])) {
        for (const c of (d.consequences || [])) {
          pairCount++;
          const r = armsRiskForThreatConsequence(clamp(Number(t.likelihood)||3,1,5), clamp(Number(c.severity)||3,1,5));
          if (r.score > maxScore) { maxScore = r.score; maxLevel = r.level; }
        }
      }
      let prev = 0, mit = 0;
      for (const t of (d.threats||[])) prev += (t.barriers||[]).length;
      for (const c of (d.consequences||[])) mit += (c.barriers||[]).length;
      const weak = [...(d.threats||[]).filter(t => barrierCoverageWeakness(t.barriers).weak),
                    ...(d.consequences||[]).filter(c => barrierCoverageWeakness(c.barriers).weak)].length;
      // validation count for diagram
      let vTotal = 2, vOk = 0;
      if (isElementValidated('hazard', d.hazard)) vOk++;
      if (isElementValidated('topEvent', d.topEvent)) vOk++;
      for (const t of (d.threats||[])) { vTotal++; if (isElementValidated('threat', t)) vOk++; for (const b of (t.barriers||[])) { vTotal++; if (isElementValidated('preventionBarrier', b)) vOk++; for (const ef of (b.escalationFactors||[])) { vTotal++; if (isElementValidated('escalationFactor', ef)) vOk++; for (const eb of (ef.barriers||[])) { vTotal++; if (isElementValidated('escalationBarrier', eb)) vOk++; } } } }
      for (const c of (d.consequences||[])) { vTotal++; if (isElementValidated('consequence', c)) vOk++; for (const b of (c.barriers||[])) { vTotal++; if (isElementValidated('mitigationBarrier', b)) vOk++; for (const ef of (b.escalationFactors||[])) { vTotal++; if (isElementValidated('escalationFactor', ef)) vOk++; for (const eb of (ef.barriers||[])) { vTotal++; if (isElementValidated('escalationBarrier', eb)) vOk++; } } } }
      return { maxScore, maxLevel, pairCount, prev, mit, weak, vOk, vTotal };
    };

    const groups = project.hazardGroups || [];
    const grouped = new Map();
    const ungrouped = [];
    for (const d of project.diagrams) {
      if (d.groupId && getHazardGroup(d.groupId)) {
        if (!grouped.has(d.groupId)) grouped.set(d.groupId, []);
        grouped.get(d.groupId).push(d);
      } else {
        ungrouped.push(d);
      }
    }
    const hasAnyGroup = grouped.size > 0;
    const showRegister = hasAnyGroup || project.diagrams.length > 1;
    if (showRegister) {
      const renderGroupBlock = (label, diagrams, hazardDesc) => {
        const rows = diagrams.map(d => {
          const s = diagramRiskSummary(d);
          const isCurrent = d.id === state.id;
          const levelPill = s.pairCount ? `<span class="pill ${s.maxLevel==='Low'?'pill-green':s.maxLevel==='Medium'?'pill-amber':'pill-red'}">${esc(s.maxLevel)} (${s.maxScore})</span>` : '<span class="field-hint">No pairs</span>';
          return `<tr${isCurrent ? ' style="background:#f0f7ff;"' : ''}>
            <td><strong>${esc(d.name || d.topEvent?.name || 'Untitled')}</strong>${isCurrent ? ' <span class="pill pill-blue">current</span>' : ''}<div class="field-hint">Top event: ${esc(d.topEvent?.name || '')}</div></td>
            <td>${(d.threats||[]).length}</td>
            <td>${(d.consequences||[]).length}</td>
            <td>${s.prev}</td>
            <td>${s.mit}</td>
            <td>${levelPill}</td>
            <td>${s.weak ? `<span class="pill pill-red">${s.weak}</span>` : '<span class="pill pill-green">0</span>'}</td>
            <td>${s.vOk}/${s.vTotal}</td>
          </tr>`;
        }).join('');
        return `
          <div class="barrier-group" style="margin-bottom:12px;">
            <div class="barrier-group-head">
              <span class="barrier-group-title">Hazard: <strong>${esc(label)}</strong></span>
              <span class="pill pill-blue">${diagrams.length} top event${diagrams.length===1?'':'s'} / bowtie${diagrams.length===1?'':'s'}</span>
            </div>
            ${hazardDesc ? `<div class="field-hint" style="padding:8px 10px 0;">${esc(hazardDesc)}</div>` : ''}
            <table class="report-table barrier-register-table">
              <thead><tr><th>Top event (bowtie)</th><th>Threats</th><th>Consequences</th><th>Prev. barriers</th><th>Mit. barriers</th><th>Max ARMS risk</th><th>Weak paths</th><th>Validated</th></tr></thead>
              <tbody>${rows || '<tr><td colspan="8" class="field-hint">No bowties.</td></tr>'}</tbody>
            </table>
          </div>`;
      };

      html += `
        <div class="report-section">
          <h3>Risk register (hazard groups)</h3>
          <p style="margin:0 0 10px;font-size:12px;color:#5a6b7c;line-height:1.6;">Several bowties can share one hazard with different top events. Each row is a bowtie (top event) in its hazard group; use this to organise the risk register.</p>`;

      for (const g of groups) {
        const ds = grouped.get(g.id);
        if (!ds || ds.length === 0) continue;
        html += renderGroupBlock(g.hazard?.name || g.name || 'Hazard group', ds, g.hazard?.description || '');
      }
      if (ungrouped.length) {
        html += renderGroupBlock('Ungrouped', ungrouped, '');
      }
      // also include groups that exist but have no diagrams? unlikely
      for (const g of groups) {
        if (grouped.has(g.id)) continue;
        html += renderGroupBlock(g.hazard?.name || g.name || 'Hazard group', [], g.hazard?.description || '');
      }

      html += `</div>`;
    }

    html += `
      <div class="report-section">
        <h3>Key metrics</h3>
        <div class="report-kpis">
          <div class="report-kpi"><div class="report-kpi-value">${counts.threats}</div><div class="report-kpi-label">Threats</div></div>
          <div class="report-kpi"><div class="report-kpi-value">${counts.consequences}</div><div class="report-kpi-label">Consequences</div></div>
          <div class="report-kpi"><div class="report-kpi-value">${counts.barriers}</div><div class="report-kpi-label">Barriers</div></div>
          <div class="report-kpi"><div class="report-kpi-value">${counts.effective}</div><div class="report-kpi-label">Effective</div></div>
          <div class="report-kpi"><div class="report-kpi-value">${counts.partial}</div><div class="report-kpi-label">Partial</div></div>
          <div class="report-kpi"><div class="report-kpi-value">${valStats.validated}/${valStats.total}</div><div class="report-kpi-label">Validated</div></div>
        </div>
      </div>`;

    // Hierarchy of controls / weak coverage
    const weakThreats = state.threats.filter(t => barrierCoverageWeakness(t.barriers).weak);
    const weakCons = state.consequences.filter(c => barrierCoverageWeakness(c.barriers).weak);
    html += `
      <div class="report-section">
        <h3>Hierarchy of controls (safety mitigation hierarchy)</h3>
        <p style="margin:0 0 10px;font-size:12px;color:#5a6b7c;line-height:1.6;">Strongest to weakest: <strong>1. Elimination</strong> → <strong>2. Substitution</strong> → <strong>3. Engineering</strong> → <strong>4. Administrative</strong> → <strong>5. PPE</strong>. Elimination/substitution are noted at hazard level. Weak coverage is flagged when a path has only Administrative/PPE (or unclassified) barriers.</p>
        <div class="report-meta" style="margin-bottom:10px;">
          <div class="report-meta-label">Hazard elimination</div><div class="report-meta-value">${esc(state.hazard.eliminationNote || 'Not assessed')}</div>
          <div class="report-meta-label">Hazard substitution</div><div class="report-meta-value">${esc(state.hazard.substitutionNote || 'Not assessed')}</div>
          <div class="report-meta-label">Weak coverage</div><div class="report-meta-value">${(weakThreats.length + weakCons.length) === 0 ? '<span class="pill pill-green">None</span>' : `<span class="pill pill-red">${weakThreats.length + weakCons.length} path(s)</span> ${esc([...weakThreats.map(t=>'Threat: '+t.name), ...weakCons.map(c=>'Consequence: '+c.name)].join(' | '))}`}</div>
        </div>
      </div>`;

    // ARMS risk section
    const riskRows = [];
    for (const t of state.threats) {
      for (const c of state.consequences) {
        const lh = clamp(Number(t.likelihood)||3,1,5);
        const sev = clamp(Number(c.severity)||3,1,5);
        const cell = armsRiskForThreatConsequence(lh, sev);
        const tol = TOLERABILITY[cell.level];
        riskRows.push(`
          <tr>
            <td><strong>${esc(t.name)}</strong> → ${esc(c.name)}</td>
            <td>${lh} — ${esc(ARMS_PROBABILITY[lh].name)}</td>
            <td>${sev} — ${esc(ARMS_SEVERITY[sev].name)}</td>
            <td><strong>${cell.score}</strong></td>
            <td><span class="pill ${cell.level === 'Low' ? 'pill-green' : cell.level === 'Medium' ? 'pill-amber' : 'pill-red'}">${esc(cell.level)}</span></td>
            <td>${esc(tol.tolerability)}</td>
          </tr>`);
      }
    }

    html += `
      <div class="report-section">
        <h3>Risk evaluation — ARMS Updated 5×5 (V2.6)</h3>
        <table class="report-table">
          <thead><tr><th>Scenario</th><th>Probability</th><th>Severity</th><th>Score</th><th>Risk level</th><th>Tolerability</th></tr></thead>
          <tbody>
            ${riskRows.join('') || '<tr><td colspan="6" class="field-hint">Add threats and consequences to evaluate risk.</td></tr>'}
          </tbody>
        </table>
        <div class="arms-axis-label">Probability guide: ${[1,2,3,4,5].map(p => `${ARMS_PROBABILITY[p].name} (${p}) ${ARMS_PROBABILITY[p].pct}`).join(' · ')}.</div>
      </div>`;

    // Threats table
    html += `
      <div class="report-section">
        <h3>Threats (left side)</h3>
        <table class="report-table">
          <thead><tr><th>Threat</th><th>Likelihood</th><th>Prevention barriers</th><th>Barrier effectiveness</th></tr></thead>
          <tbody>
            ${state.threats.map(t => `
              <tr>
                <td><strong>${esc(t.name)}</strong><div class="field-hint">${esc(t.description || '')}</div></td>
                <td>P${t.likelihood || 3} (${esc(ARMS_PROBABILITY[t.likelihood||3].name)})</td>
                <td>${t.barriers.length}</td>
                <td>${t.barriers.map(b => effectivenessPill(b.effectiveness)).join(' ') || '<span class="pill pill-red">No barriers</span>'}</td>
              </tr>`).join('') || '<tr><td colspan="4" class="field-hint">No threats.</td></tr>'}
          </tbody>
        </table>
      </div>`;

    // Consequences table
    html += `
      <div class="report-section">
        <h3>Consequences (right side)</h3>
        <table class="report-table">
          <thead><tr><th>Consequence</th><th>Severity</th><th>Category</th><th>Mitigation barriers</th><th>Barrier effectiveness</th></tr></thead>
          <tbody>
            ${state.consequences.map(c => `
              <tr>
                <td><strong>${esc(c.name)}</strong><div class="field-hint">${esc(c.description || '')}</div></td>
                <td>S${c.severity || 3} (${esc(ARMS_SEVERITY[c.severity||3].name)})</td>
                <td>${esc(c.riskCategory || 'Safety')}</td>
                <td>${c.barriers.length}</td>
                <td>${c.barriers.map(b => effectivenessPill(b.effectiveness)).join(' ') || '<span class="pill pill-red">No barriers</span>'}</td>
              </tr>`).join('') || '<tr><td colspan="5" class="field-hint">No consequences.</td></tr>'}
          </tbody>
        </table>
      </div>`;

    // Barrier register (grouped by threat & consequence)
    const hocChip = (level) => {
      if (!level) return 'Not assessed';
      return `<span class="hoc-level hoc-${escAttr(level.toLowerCase())}">${esc(level)}</span>`;
    };
    const negativeBarrierHint = (name) =>
      /^(no|lack of|missing|absence of|without)\b/i.test(String(name || '').trim())
        ? '<div class="field-hint hoc-rewrite">\u26a0 Reword as an action/control (not “No X”).</div>'
        : '';
    const barrierGroup = (kindLabel, name, barriers, side) => {
      const weak = barrierCoverageWeakness(barriers).weak;
      return `
        <div class="barrier-group">
          <div class="barrier-group-head">
            <span class="barrier-group-title">${esc(kindLabel)}: <strong>${esc(name)}</strong></span>
            <span class="pill ${weak ? 'pill-red' : 'pill-green'}">Gap flag: ${weak ? 'Yes' : 'No'}</span>
          </div>
          ${barriers.length ? `
          <table class="report-table barrier-register-table">
            <thead><tr><th>Barrier</th><th>Side</th><th>Control level</th><th>Type</th></tr></thead>
            <tbody>
              ${barriers.map(b => `
                <tr>
                  <td><strong>${esc(b.name)}</strong>${negativeBarrierHint(b.name)}</td>
                  <td>${esc(side)}</td>
                  <td>${hocChip(b.controlLevel)}</td>
                  <td>${esc(barrierDependency(b) || 'Not assessed')}</td>
                </tr>`).join('')}
            </tbody>
          </table>` : '<div class="field-hint">No barriers.</div>'}
        </div>`;
    };

    html += `
      <div class="report-section">
        <h3>Barrier register</h3>
        <p style="margin:0 0 10px;font-size:12px;color:#5a6b7c;line-height:1.6;">Each barrier is worded as an action or control (never “No X”). <strong>Gap flag = Yes</strong> when the strongest barrier on that path is Administrative or PPE only (or unassessed) &mdash; a Hierarchy-of-Controls gap.</p>
        ${state.threats.map(t => barrierGroup('Threat', t.name, t.barriers, 'Preventive')).join('')}
        ${state.consequences.map(c => barrierGroup('Consequence', c.name, c.barriers, 'Recovery')).join('')}
        ${(state.threats.length === 0 && state.consequences.length === 0) ? '<div class="field-hint">No threats or consequences yet.</div>' : ''}
      </div>`;

    body.innerHTML = html;
  }

  // ------------------------------------------------------------
  // ISIT taxonomy search & insert
  // ------------------------------------------------------------
  const ISIT_ROLE_OPTIONS = [
    { value: 'hazard', label: 'Hazard' },
    { value: 'topEvent', label: 'Top event' },
    { value: 'threat', label: 'Threat' },
    { value: 'consequence', label: 'Consequence' },
    { value: 'preventionBarrier', label: 'Prevention barrier' },
    { value: 'mitigationBarrier', label: 'Mitigation barrier' },
    { value: 'escalationFactor', label: 'Escalation factor' },
    { value: 'escalationBarrier', label: 'Escalation barrier' }
  ];

  let isitLimit = 20;

  function isitSearchRows(term) {
    const tokens = normalizePhrase(term).split(' ').filter(Boolean);
    if (!tokens.length) return ISIT_ROWS.slice(0, isitLimit);
    return ISIT_ROWS.filter(r => tokens.every(t => r._search.includes(t))).slice(0, isitLimit);
  }

  function renderIsitResults() {
    const list = document.getElementById('isitResults');
    if (!list) return;
    const meta = document.getElementById('isitResultMeta');
    const more = document.getElementById('isitShowMore');
    const search = document.getElementById('isitSearch');
    const term = search?.value || '';
    const matched = isitSearchRows(term);
    if (meta) meta.textContent = `${matched.length} shown${term.trim() ? ` of ${ISIT_ROWS.length} descriptors` : ''}`;
    if (more) more.hidden = matched.length < isitLimit;
    if (!matched.length) {
      list.innerHTML = '<div class="isit-empty">No ISIT descriptors match that search.</div>';
      return;
    }
    list.innerHTML = matched.map(r => {
      const suggested = isitSuggestKind(r);
      const name = isitTermLabel(r);
      const path = [r.l1, r.l2, r.l3 && r.l3 !== name ? r.l3 : '', r.l4 && r.l4 !== name ? r.l4 : '']
        .filter(Boolean).join(' / ');
      return `<div class="isit-result" data-code="${escAttr(r.c)}">
        <div class="isit-result-head"><span class="isit-code">${esc(r.c)}</span><span class="isit-path">${esc(path)}</span></div>
        <div class="isit-result-name">${esc(name)}</div>
        ${r.d ? `<div class="isit-result-def">${esc(r.d)}</div>` : ''}
        <div class="isit-result-actions">
          <select class="prop-select isit-role-select" aria-label="Bowtie role for ${escAttr(name)}">
            ${ISIT_ROLE_OPTIONS.map(o => `<option value="${o.value}" ${o.value === suggested ? 'selected' : ''}>${esc(o.label)}</option>`).join('')}
          </select>
          <button type="button" class="btn isit-add-btn" data-code="${escAttr(r.c)}">Add</button>
        </div>
      </div>`;
    }).join('');
  }

  function insertIsitElement(code, kind) {
    const row = ISIT_ROWS.find(r => r.c === code);
    if (!row) return;
    const name = isitTermLabel(row);
    const desc = row.d
      ? `${row.d} [ISIT ${row.c}]`
      : `ISIT ${row.c} — ${[row.l1, row.l2, row.l3, row.l4].filter(Boolean).join(' / ')}`;
    openValidationDialog({
      mode: 'add',
      kind,
      prefill: { name, desc },
      targetId: pickDefaultTargetId(kind)
    });
  }

  // ------------------------------------------------------------
  // Events
  // ------------------------------------------------------------
  function bindEvents() {
    // Palette
    document.querySelectorAll('.palette-item[data-add]').forEach(btn => {
      btn.addEventListener('click', () => {
        const kind = btn.getAttribute('data-add');
        switch (kind) {
          case 'threat': addThreat(); break;
          case 'consequence': addConsequence(); break;
          case 'preventionBarrier': addPreventionBarrier(); break;
          case 'mitigationBarrier': addMitigationBarrier(); break;
          case 'escalationFactor': addEscalationFactor(); break;
          case 'escalationBarrier': addEscalationBarrier(); break;
        }
      });
    });

    // ISIT search & insert
    const isitSearch = document.getElementById('isitSearch');
    if (isitSearch) isitSearch.addEventListener('input', () => {
      isitLimit = 20;
      renderIsitResults();
    });
    const isitMore = document.getElementById('isitShowMore');
    if (isitMore) isitMore.addEventListener('click', () => {
      isitLimit += 20;
      renderIsitResults();
    });
    const isitResults = document.getElementById('isitResults');
    if (isitResults) isitResults.addEventListener('click', (e) => {
      const btn = e.target.closest('.isit-add-btn');
      if (!btn) return;
      const result = btn.closest('.isit-result');
      const kind = result?.querySelector('.isit-role-select')?.value || 'threat';
      insertIsitElement(btn.getAttribute('data-code'), kind);
    });

    // Diagram click (delegation)
    const diagramEl = document.getElementById('diagram');
    diagramEl.addEventListener('click', (e) => {
      if (suppressClick) { suppressClick = false; return; }
      const node = e.target.closest('[data-kind][data-id]');
      if (!node) return;
      const kind = node.getAttribute('data-kind');
      const id = node.getAttribute('data-id');
      handleNodeClick(kind, id);
    });

    // Node dragging — free placement like the device-checker canvas.
    diagramEl.addEventListener('mousedown', (e) => {
      suppressClick = false;
      const node = e.target.closest('.node[data-kind][data-id]');
      if (!node || e.button !== 0) return;
      const kind = node.getAttribute('data-kind');
      const id = node.getAttribute('data-id');
      const off = offsetOf(kind, id) || { dx: 0, dy: 0 };
      drag = { kind, id, origDx: off.dx || 0, origDy: off.dy || 0, startX: e.clientX, startY: e.clientY, moved: false };
      e.preventDefault();
    });

    document.addEventListener('mousemove', (e) => {
      if (!drag) return;
      const dx = drag.origDx + (e.clientX - drag.startX) / zoom;
      const dy = drag.origDy + (e.clientY - drag.startY) / zoom;
      if (!drag.moved) {
        if (Math.abs(e.clientX - drag.startX) < 4 && Math.abs(e.clientY - drag.startY) < 4) return;
        drag.moved = true;
        isDragging = true;
        handleNodeClick(drag.kind, drag.id);
        pushHistory();
        document.body.classList.add('is-dragging');
      }
      setNodeOffset(drag.kind, drag.id, dx, dy);
      renderDiagram();
    });

    document.addEventListener('mouseup', () => {
      if (!drag) return;
      const moved = drag.moved;
      drag = null;
      if (moved) {
        isDragging = false;
        suppressClick = true;
        document.body.classList.remove('is-dragging');
      }
    });

    document.getElementById('btnResetLayout')?.addEventListener('click', clearLayoutOverrides);

    // Risk tab: click a risk pair to activate the linked branch on the diagram
    document.getElementById('propertiesBody').addEventListener('click', (e) => {
      if (e.target.closest('details')) return; // keep the risk-calculation toggle
      const box = e.target.closest('[data-activate-kind][data-activate-id]');
      if (!box) return;
      handleNodeClick(box.getAttribute('data-activate-kind'), box.getAttribute('data-activate-id'));
    });

    // Project/diagram name & selector
    document.getElementById('projectName').addEventListener('input', (e) => {
      state.name = e.target.value;
      document.getElementById('crumbName').textContent = state.name || 'Diagram';
    // ARMS badge in legend (created once)
    const legend = document.querySelector('.canvas-legend');
    if (legend && !document.getElementById('armsLegendBadge')) {
      const badge = document.createElement('span');
      badge.id = 'armsLegendBadge';
      badge.className = 'legend-item';
      badge.setAttribute('data-matrix-tip', 'ARMS Updated 5x5 (V2.6)\nSource: Proposed Matrices.xlsx\nTolerability: Tolerability Table (V1.2)');
      badge.innerHTML = '<span class="legend-dot" style="background:#1f6feb"></span>ARMS 5×5 (V2.6)';
      legend.appendChild(badge);
    }
      renderDiagramSelector();
    });
    document.getElementById('projectName').addEventListener('change', () => { pushHistory(); });

    document.getElementById('diagramSelect').addEventListener('change', (e) => switchDiagram(e.target.value));
    document.getElementById('groupMap')?.addEventListener('click', (e) => {
      const btn = e.target.closest('[data-switch-diagram]');
      if (!btn) return;
      switchDiagram(btn.getAttribute('data-switch-diagram'));
    });
    document.getElementById('registerView')?.addEventListener('click', (e) => {
      const reportBtn = e.target.closest('#btnRiskRegisterReport');
      if (reportBtn) { openReport(); return; }
      const link = e.target.closest('[data-rr-diagram]');
      if (!link) return;
      const diaId = link.getAttribute('data-rr-diagram');
      const kind = link.getAttribute('data-rr-kind');
      const id = link.getAttribute('data-rr-id');
      if (diaId && diaId !== project.activeDiagramId) switchDiagram(diaId);
      if (kind && id) {
        viewMode = 'bowtie';
        applyViewMode();
        handleNodeClick(kind, id);
      } else {
        viewMode = 'bowtie';
        applyViewMode();
        render();
      }
    });
    document.getElementById('btnAddDiagram').addEventListener('click', addDiagram);
    document.getElementById('btnAddTopEventSameHazard')?.addEventListener('click', addTopEventSameHazard);
    document.getElementById('btnDeleteDiagram').addEventListener('click', deleteCurrentDiagram);

    // Toolbar
    document.getElementById('btnUndo').addEventListener('click', undo);
    document.getElementById('btnRedo').addEventListener('click', redo);
    document.getElementById('btnNew').addEventListener('click', newProject);
    document.getElementById('btnSave').addEventListener('click', saveProject);
    document.getElementById('btnLoad').addEventListener('click', () => document.getElementById('fileInput').click());
    document.getElementById('fileInput').addEventListener('change', loadProjectFromFile);
    document.getElementById('btnExportSvg').addEventListener('click', exportSVG);
    document.getElementById('btnExportPng').addEventListener('click', exportPNG);
    document.getElementById('btnDeleteSelected').addEventListener('click', deleteSelected);
    document.getElementById('btnReport').addEventListener('click', openReport);
    // Build guide is inline in Properties; modal hooks are optional if modal markup exists.
    const bindIfExists = (id, evt, fn) => {
      const el = document.getElementById(id);
      if (el) el.addEventListener(evt, fn);
    };
    bindIfExists('btnBuildGuide', 'click', openGuide);
    bindIfExists('btnCloseGuide', 'click', closeGuide);
    bindIfExists('guideBackdrop', 'click', closeGuide);
    bindIfExists('btnClassify', 'click', classifyPhrase);
    bindIfExists('btnGuideDecision', 'click', decideWithQuestions);
    bindIfExists('guideInput', 'keydown', (e) => {
      if (e.key === 'Enter') { e.preventDefault(); classifyPhrase(); }
    });

    // Report modal
    document.getElementById('btnCloseReport').addEventListener('click', closeReport);
    document.getElementById('reportBackdrop').addEventListener('click', closeReport);
    document.getElementById('btnPrintReport').addEventListener('click', () => window.print());

    // Tabs
    document.querySelectorAll('[data-prop-tab]').forEach(btn => {
      btn.addEventListener('click', () => {
        activePropTab = btn.getAttribute('data-prop-tab');
        renderProperties();
        syncFilterUI();
      });
    });

    // Filters / display
    document.getElementById('filterBarrier').addEventListener('change', (e) => { filterBarrier = e.target.value; renderDiagram(); });
    document.getElementById('toggleEscalations').addEventListener('change', (e) => { showEscalations = e.target.checked; renderDiagram(); });
    document.getElementById('toggleBarrierLabels').addEventListener('change', (e) => { showBarrierLabels = e.target.checked; renderDiagram(); });

    // View switch
    document.getElementById('btnViewBowtie')?.addEventListener('click', () => { viewMode = 'bowtie'; applyViewMode(); render(); });
    document.getElementById('btnViewOutline')?.addEventListener('click', () => { viewMode = 'outline'; applyViewMode(); renderOutline(); });
    document.getElementById('btnViewRegister')?.addEventListener('click', () => { viewMode = 'register'; applyViewMode(); renderRiskRegister(); });

    // Outline click (select element)
    document.getElementById('outlineView')?.addEventListener('click', (e) => {
      const btn = e.target.closest('.outline-item[data-kind][data-id]');
      if (!btn) return;
      handleNodeClick(btn.getAttribute('data-kind'), btn.getAttribute('data-id'));
    });

    // Zoom
    document.getElementById('btnZoomIn').addEventListener('click', () => { zoom = clamp(zoom + 0.1, 0.4, 2.2); renderDiagram(); updateZoomLabel(); });
    document.getElementById('btnZoomOut').addEventListener('click', () => { zoom = clamp(zoom - 0.1, 0.4, 2.2); renderDiagram(); updateZoomLabel(); });
    document.getElementById('btnZoomFit').addEventListener('click', fitToScreen);

    // Keyboard
    document.addEventListener('keydown', (e) => {
      if (document.getElementById('validationDialog')?.open) return;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) return;

      const mod = e.metaKey || e.ctrlKey;
      if (mod && !e.shiftKey && e.key.toLowerCase() === 'z') { e.preventDefault(); undo(); return; }
      if (mod && (e.key.toLowerCase() === 'y' || (e.shiftKey && e.key.toLowerCase() === 'z'))) { e.preventDefault(); redo(); return; }

      if (e.key === 'Delete' || e.key === 'Backspace') {
        e.preventDefault();
        deleteSelected();
      }
      if (e.key === 'Escape') {
        closeReport();
        closeGuide();
        selection = null;
        render();
      }
    });

    // Refit on resize (debounced)
    let resizeT;
    window.addEventListener('resize', () => {
      clearTimeout(resizeT);
      resizeT = setTimeout(() => { fitToScreen(); }, 120);
    });
  }

  function updateZoomLabel() {
    document.getElementById('zoomLabel').textContent = Math.round(zoom * 100) + '%';
  }

  function handleNodeClick(kind, id) {
    switch (kind) {
      case 'hazard':
        selection = { kind: 'hazard', id };
        break;
      case 'topEvent':
        selection = { kind: 'topEvent', id };
        break;
      case 'threat':
        selection = { kind: 'threat', id };
        break;
      case 'consequence':
        selection = { kind: 'consequence', id };
        break;
      case 'preventionBarrier': {
        const loc = locateBarrier(id);
        selection = { kind: 'preventionBarrier', id, threatId: loc ? loc.ownerId : null };
        break;
      }
      case 'mitigationBarrier': {
        const loc = locateBarrier(id);
        selection = { kind: 'mitigationBarrier', id, consequenceId: loc ? loc.ownerId : null };
        break;
      }
      case 'escalationFactor':
        selection = { kind: 'escalationFactor', id };
        break;
      case 'escalationBarrier':
        selection = { kind: 'escalationBarrier', id };
        break;
      default:
        return;
    }
    render();
  }

  // ------------------------------------------------------------
  // File operations
  // ------------------------------------------------------------
  function newProject() {
    if (!confirm('Create a new project? Unsaved changes will be lost.')) return;
    project = defaultProject();
    syncStateRef();
    selection = { kind: 'topEvent', id: state.topEvent.id };
    zoom = 1;
    history.stack = [];
    history.index = -1;
    pushHistory();
    render();
    fitToScreen();
    toast('New project created');
  }

  function addDiagram() {
    openValidationDialog({
      mode: 'newDiagram',
      step: 1,
      kind: 'hazard',
      draftDiagram: {}
    });
  }

  function addTopEventSameHazard() {
    // Groups bowties: several bowties share one hazard with different top events.
    const existingGroup = state.groupId ? getHazardGroup(state.groupId) : null;
    openValidationDialog({
      mode: 'newTopEvent',
      step: 1,
      kind: 'topEvent',
      groupId: existingGroup?.id || null,
      scope: { hazard: (existingGroup?.hazard?.name) || state.hazard?.name || '', topEvent: '' }
    });
  }

  function deleteCurrentDiagram() {
    if (project.diagrams.length <= 1) { toast('A project must have at least one diagram.'); return; }
    if (!confirm('Delete the current diagram?')) return;
    const idx = project.diagrams.findIndex(d => d.id === project.activeDiagramId);
    const deleted = project.diagrams.find(d => d.id === project.activeDiagramId);
    project.diagrams = project.diagrams.filter(d => d.id !== project.activeDiagramId);
    // Clean up empty hazard groups
    project.hazardGroups = (project.hazardGroups || []).filter(g => project.diagrams.some(d => d.groupId === g.id));
    const next = project.diagrams[Math.max(0, idx - 1)] || project.diagrams[0];
    project.activeDiagramId = next.id;
    syncStateRef();
    selection = { kind: 'topEvent', id: state.topEvent.id };
    pushHistory();
    render();
    fitToScreen();
    toast('Diagram deleted');
  }

  function switchDiagram(id) {
    if (!id || id === project.activeDiagramId) return;
    project.activeDiagramId = id;
    syncStateRef();
    selection = { kind: 'topEvent', id: state.topEvent.id };
    render();
    fitToScreen();
  }

  function saveProject() {
    normalizeProject(project);
    const data = JSON.stringify(project, null, 2);
    const blob = new Blob([data], { type: 'application/json' });
    const name = slugify(project.name || state.name || 'bowtie-project') + '.json';
    downloadBlob(blob, name);
    toast('Project saved');
  }

  function loadProjectFromFile(e) {
    const file = e.target.files && e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const data = JSON.parse(String(reader.result));
        let loaded;
        if (data && Array.isArray(data.diagrams)) {
          loaded = normalizeProject(data);
        } else if (data && data.hazard && data.topEvent) {
          // legacy single-diagram file
          normalizeDiagram(data);
          loaded = {
            version: 2,
            name: data.name || 'Imported Bowtie Project',
            diagrams: [data],
            activeDiagramId: data.id
          };
        } else {
          throw new Error('Invalid bowtie file.');
        }
        project = loaded;
        syncStateRef();
        selection = { kind: 'topEvent', id: state.topEvent.id };
        zoom = 1;
        history.stack = [];
        history.index = -1;
        pushHistory();
        render();
        fitToScreen();
        toast('Project loaded');
      } catch (err) {
        console.error(err);
        alert('Could not load file: ' + (err.message || err));
      } finally {
        e.target.value = '';
      }
    };
    reader.readAsText(file);
  }

  function normalizeDiagram(s) {
    if (!s) return;
    if (!s.id) s.id = uid('dia');
    if (!s.version) s.version = 2;
    if (s.groupId === undefined) s.groupId = null;
    if (!s.layoutOverrides) s.layoutOverrides = {};
    if (!s.hazard) s.hazard = { id: uid('haz'), name: 'Hazard', description: '' };
    if (!s.topEvent) s.topEvent = { id: uid('te'), name: 'Top Event', description: '' };
    if (!s.hazard.id) s.hazard.id = uid('haz');
    if (!s.topEvent.id) s.topEvent.id = uid('te');
    if (!Array.isArray(s.threats)) s.threats = [];
    if (!Array.isArray(s.consequences)) s.consequences = [];
    for (const t of s.threats) {
      if (!t.id) t.id = uid('thr');
      if (t.likelihood == null) t.likelihood = 3;
      t.likelihood = clamp(parseInt(t.likelihood, 10) || 3, 1, 5);
      if (!Array.isArray(t.barriers)) t.barriers = [];
      for (const b of t.barriers) normalizeBarrier(b);
    }
    for (const c of s.consequences) {
      if (!c.id) c.id = uid('con');
      if (c.severity == null) c.severity = 3;
      c.severity = clamp(parseInt(c.severity, 10) || 3, 1, 5);
      if (!c.riskCategory) c.riskCategory = 'Safety';
      if (!Array.isArray(c.barriers)) c.barriers = [];
      for (const b of c.barriers) normalizeBarrier(b);
    }
  }
  // backward compat
  function normalizeState(s) { normalizeDiagram(s); }

  function normalizeBarrier(b) {
    if (!b.id) b.id = uid('bar');
    if (!b.type) b.type = 'Active';
    if (b.controlLevel == null) b.controlLevel = '';
    if (b.dependency == null) b.dependency = '';
    if (!b.effectiveness) b.effectiveness = 'Not assessed';
    if (!b.criticality) b.criticality = 'Medium';
    if (!b.status) b.status = 'Existing';
    if (b.responsible == null) b.responsible = '';
    if (!Array.isArray(b.escalationFactors)) b.escalationFactors = [];
    for (const ef of b.escalationFactors) {
      if (!ef.id) ef.id = uid('esc');
      if (!Array.isArray(ef.barriers)) ef.barriers = [];
      for (const eb of ef.barriers) {
        if (!eb.id) eb.id = uid('bar');
        if (!eb.type) eb.type = 'Active';
        if (eb.controlLevel == null) eb.controlLevel = '';
        if (eb.dependency == null) eb.dependency = '';
        if (!eb.effectiveness) eb.effectiveness = 'Not assessed';
        if (!eb.criticality) eb.criticality = 'Medium';
        if (!eb.status) eb.status = 'Existing';
        if (eb.responsible == null) eb.responsible = '';
        if (!Array.isArray(eb.escalationFactors)) eb.escalationFactors = [];
      }
    }
  }

  function normalizeHazardGroup(g) {
    if (!g || typeof g !== 'object') return null;
    if (!g.id) g.id = uid('grp');
    if (!g.name) g.name = 'Hazard group';
    if (!g.hazard || typeof g.hazard !== 'object') g.hazard = { name: g.name, description: '' };
    if (!g.hazard.name) g.hazard.name = g.name;
    if (g.hazard.description == null) g.hazard.description = '';
    if (g.hazard.eliminationNote == null) g.hazard.eliminationNote = '';
    if (g.hazard.substitutionNote == null) g.hazard.substitutionNote = '';
    return g;
  }

  function normalizeProject(p) {
    if (!p || typeof p !== 'object') throw new Error('Invalid project');
    if (!Array.isArray(p.diagrams)) {
      // maybe it's a single diagram
      if (p.hazard && p.topEvent) {
        const d = p;
        normalizeDiagram(d);
        return { version: 3, name: d.name || 'Bowtie Project', hazardGroups: [], diagrams: [d], activeDiagramId: d.id };
      }
      throw new Error('Invalid project file');
    }
    p.version = Math.max(Number(p.version) || 2, 3);
    p.name = p.name || 'Bowtie Project';
    if (!Array.isArray(p.hazardGroups)) p.hazardGroups = [];
    p.hazardGroups = p.hazardGroups.map(normalizeHazardGroup).filter(Boolean);
    for (const d of p.diagrams) normalizeDiagram(d);
    // drop dangling group references
    const groupIds = new Set(p.hazardGroups.map(g => g.id));
    for (const d of p.diagrams) {
      if (d.groupId && !groupIds.has(d.groupId)) d.groupId = null;
    }
    if (!p.activeDiagramId || !p.diagrams.find(d => d.id === p.activeDiagramId)) {
      p.activeDiagramId = p.diagrams[0]?.id;
    }
    if (p.diagrams.length === 0) {
      const d = defaultDiagram();
      p.diagrams.push(d);
      p.activeDiagramId = d.id;
    }
    return p;
  }

  function slugify(name) {
    return String(name || 'bowtie')
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .slice(0, 60) || 'bowtie';
  }

  function getSvgElement() {
    return document.querySelector('#diagram svg.bowtie-svg');
  }

  function exportSVG() {
    const svg = getSvgElement();
    if (!svg) return;
    const clone = svg.cloneNode(true);
    // remove selection highlight styling filter references are fine (defs included)
    // inline background
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    clone.style.background = '#f8fafc';

    // add white background rect at start
    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('x', '0');
    bg.setAttribute('y', '0');
    bg.setAttribute('width', clone.getAttribute('width'));
    bg.setAttribute('height', clone.getAttribute('height'));
    bg.setAttribute('fill', '#f8fafc');
    clone.insertBefore(bg, clone.firstChild);

    const serializer = new XMLSerializer();
    let source = serializer.serializeToString(clone);
    if (!source.match(/^<\?xml/)) {
      source = '<?xml version="1.0" standalone="no"?>\n' + source;
    }
    const blob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    downloadBlob(blob, slugify(state.name) + '.svg');
    toast('SVG exported');
  }

  function exportPNG() {
    const svg = getSvgElement();
    if (!svg) return;
    const clone = svg.cloneNode(true);
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');

    const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
    bg.setAttribute('x', '0');
    bg.setAttribute('y', '0');
    bg.setAttribute('width', clone.getAttribute('width'));
    bg.setAttribute('height', clone.getAttribute('height'));
    bg.setAttribute('fill', '#f8fafc');
    clone.insertBefore(bg, clone.firstChild);

    const serializer = new XMLSerializer();
    const source = serializer.serializeToString(clone);
    const svgBlob = new Blob([source], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(svgBlob);

    const img = new Image();
    img.onload = function () {
      const scale = 2; // higher res
      const canvas = document.createElement('canvas');
      canvas.width = parseInt(clone.getAttribute('width'), 10) * scale;
      canvas.height = parseInt(clone.getAttribute('height'), 10) * scale;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#f8fafc';
      ctx.fillRect(0, 0, canvas.width, canvas.height);
      ctx.setTransform(scale, 0, 0, scale, 0, 0);
      ctx.drawImage(img, 0, 0);
      URL.revokeObjectURL(url);
      canvas.toBlob((blob) => {
        if (!blob) { toast('PNG export failed'); return; }
        downloadBlob(blob, slugify(state.name) + '.png');
        toast('PNG exported');
      }, 'image/png');
    };
    img.onerror = function () {
      URL.revokeObjectURL(url);
      toast('PNG export failed');
    };
    img.src = url;
  }

  function fitToScreen() {
    const svg = getSvgElement();
    const viewport = document.getElementById('canvasViewport');
    if (!svg || !viewport) return;
    const w = parseFloat(svg.getAttribute('width')) || 1000;
    const h = parseFloat(svg.getAttribute('height')) || 600;
    const availW = viewport.clientWidth - 56;
    const availH = viewport.clientHeight - 56;
    const scale = Math.min(availW / w, availH / h, 1.2);
    zoom = clamp(scale, 0.3, 2.2);
    renderDiagram();
    updateZoomLabel();
  }

  // ------------------------------------------------------------
  // Build Guide
  // ------------------------------------------------------------
  function expectedCategoryForKind(kind) {
    if (kind === 'hazard') return 'Hazard';
    if (kind === 'topEvent') return 'Top Event';
    if (kind === 'threat') return 'Threat / Cause';
    if (kind === 'consequence') return 'Consequence';
    return null;
  }

  function classifyPhraseResult(raw, opts = {}) {
    const phrase = String(raw || '').trim().toLowerCase();
    if (!phrase) {
      return { category: null, why: 'Please enter a phrase first.', needsInfo: true };
    }

    const isitRow = ISIT_DESCRIPTOR_INDEX.get(phrase);
    if (isitRow) {
      const isitKind = isitSuggestKind(isitRow);
      const isitCategory = expectedCategoryForKind(isitKind);
      if (isitCategory) {
        return {
          category: isitCategory,
          why: `ISIT ${isitRow.c} is listed under ${isitRow.l2}${isitRow.l3 ? ' / ' + isitRow.l3 : ''}.`
        };
      }
    }

    const hazardHints = ['driving', 'highway', 'motorway', 'carrying passengers', 'storing fuel', 'fuel storage', 'normal operation', 'routine operation', 'operation', 'activity', 'flying', 'aircraft operation', 'turnaround', 'maintenance', 'handling baggage', 'catering', 'refuelling', 'refueling', 'battery', 'batteries', 'lithium', 'lithum', 'in baggage', 'dangerous goods', 'fuel', 'passengers', 'cargo', 'passenger transport', 'air transport'];
    const topEventHints = ['loss of control', 'skid', 'skidding', 'loss of separation', 'runway incursion', 'lost control', 'uncontrolled descent', 'engine failure', 'fire starts', 'fuel leak', 'thermal runaway', 'battery fire', 'fire', 'smoke', 'ignition'];
    const threatHints = ['icy', 'ice', 'snow', 'rain', 'blown tire', 'tyre blow', 'blowout', 'distracted', 'fatigue', 'tired', 'maintenance error', 'wrong', 'error', 'failure', 'low visibility', 'fog', 'debris', 'bird strike', 'time pressure', 'missed check', 'skip', 'skipped', 'slippery', 'poor maintenance', 'defect', 'damaged', 'short circuit', 'overheated', 'overheating', 'leak', 'leaking', 'missing check'];
    const consequenceHints = ['collision', 'crash', 'hull loss', 'injury', 'fatal', 'fatality', 'damage', 'loss of life', 'serious injury', 'evacuation', 'fire spreading'];

    if (topEventHints.some(h => phrase.includes(h))) {
      return { category: 'Top Event', why: 'It describes a loss of control or unsafe state — the accident has not happened yet, so recovery is still possible.' };
    }
    if (consequenceHints.some(h => phrase.includes(h))) {
      return { category: 'Consequence', why: 'It describes an undesired outcome after control is lost, not the loss of control itself.' };
    }
    if (threatHints.some(h => phrase.includes(h))) {
      return { category: 'Threat / Cause', why: 'It is a specific condition, failure, or error that can drive you toward the top event.' };
    }
    if (hazardHints.some(h => phrase.includes(h))) {
      return { category: 'Hazard', why: 'It sounds like a normal part of the activity/business — you would not remove it unless you stopped the operation.' };
    }
    return { category: null, why: 'I can’t classify it confidently from keywords alone. Use the decision tree questions.', needsInfo: true };
  }

  function verdictHtml(expected, result) {
    if (!expected) {
      return `<span class="answer-label">${esc(result.category || 'Review')}</span><p>${esc(result.why)}</p>`;
    }
    if (result.category === expected) {
      return `<span class="answer-label guide-pass">Looks right</span><p>This fits a <strong>${esc(expected)}</strong>. ${esc(result.why)}</p>`;
    }
    if (result.category) {
      return `<span class="answer-label guide-warn">Check this</span><p>This sounds more like a <strong>${esc(result.category)}</strong> than a <strong>${esc(expected)}</strong>. ${esc(result.why)}</p>`;
    }
    return `<span class="answer-label guide-warn">Check this</span><p>${esc(result.why)} For a <strong>${esc(expected)}</strong>, use the questions: normal activity → Hazard; loss of control → Top Event; specific cause → Threat; final undesired outcome → Consequence.</p>`;
  }

  function testCurrentElementIntoAnswer() {
    const answer = document.getElementById('guideAnswer');
    if (!answer) return;
    const sel = findSelected();
    if (!sel) {
      answer.innerHTML = '<p class="empty-props-text">Select an element on the diagram first, then test it here.</p>';
      return;
    }
    const raw = sel.item.name || '';
    const input = document.getElementById('guideInput');
    if (input) input.value = raw;
    const expected = expectedCategoryForKind(sel.kind);
    const result = classifyPhraseResult(raw);
    const d = result.category === 'Hazard' ? DEFINITIONS.hazard : result.category === 'Top Event' ? DEFINITIONS.topEvent : result.category === 'Threat / Cause' ? DEFINITIONS.threat : null;
    answer.innerHTML = `
      <span class="answer-label">Testing: ${esc(labelForKind(sel.kind))}</span>
      ${verdictHtml(expected, result)}
      <div class="tooltip-example"><strong>Current name.</strong> ${esc(raw)}</div>
      ${d ? `<div class="tooltip-example"><strong>Definition.</strong> ${esc(d.def)}</div>` : ''}`;
  }

  function updateInlineClassification() {
    const box = document.getElementById('classificationCheck');
    const wrap = document.querySelector('.classify-inline');
    if (!box || !wrap) return;
    const sel = findSelected();
    if (!sel) return;

    const expected = expectedCategoryForKind(sel.kind);
    const answers = {
      q1: document.getElementById('classifyQ1')?.value || '',
      q2: document.getElementById('classifyQ2')?.value || '',
      q3: document.getElementById('classifyQ3')?.value || '',
      q4: document.getElementById('classifyQ4')?.value || ''
    };

    // Restore answers when switching between elements
    if (!sel.item._classifyAnswers) sel.item._classifyAnswers = {};
    for (const k of Object.keys(answers)) {
      if (answers[k]) sel.item._classifyAnswers[k] = answers[k];
      else if (sel.item._classifyAnswers[k]) {
        answers[k] = sel.item._classifyAnswers[k];
        const el = document.getElementById('classify' + k.toUpperCase());
        if (el) el.value = answers[k];
      }
    }

    let result = classifyPhraseResult(sel.item.name || '');

    // Answers override keyword guessing (clearer and linear)
    if (answers.q2 === 'yes') result = { category: 'Top Event', why: 'You answered that control was lost but the final outcome has not happened yet.' };
    else if (answers.q4 === 'yes') result = { category: 'Consequence', why: 'You answered that this is the final undesired outcome after control was lost.' };
    else if (answers.q3 === 'yes') result = { category: 'Threat / Cause', why: 'You answered that this is a specific condition or failure driving toward loss of control.' };
    else if (answers.q1 === 'yes') result = { category: 'Hazard', why: 'You answered that this is a normal part of the activity/business.' };

    const needsAnswers = !result.category;
    box.innerHTML = verdictHtml(expected, result);
    if (needsAnswers) {
      box.innerHTML += `<div class="field-hint">No confident answer yet — answer one or more questions above. The first matching rule wins: Q2 → Top Event, Q4 → Consequence, Q3 → Threat, Q1 → Hazard.</div>`;
    }
    box.style.display = 'block';
  }

  function openGuide(opts = {}) {
    const m = document.getElementById('guideModal');
    if (!m) return;
    m.classList.add('show');
    m.setAttribute('aria-hidden', 'false');
    const input = document.getElementById('guideInput');
    const answer = document.getElementById('guideAnswer');

    if (opts.testCurrent) {
      testCurrentElementIntoAnswer();
      return;
    }
    if (input) input.value = '';
    if (answer) answer.innerHTML = '<p class="empty-props-text">Enter a phrase and click Classify to get a guided suggestion.</p>';
  }

  function closeGuide() {
    const m = document.getElementById('guideModal');
    if (!m) return;
    m.classList.remove('show');
    m.setAttribute('aria-hidden', 'true');
  }

  function classifyPhrase() {
    const input = document.getElementById('guideInput');
    const answer = document.getElementById('guideAnswer');
    if (!input || !answer) return;
    const raw = input.value.trim();
    const result = classifyPhraseResult(raw);
    const d = result.category === 'Hazard' ? DEFINITIONS.hazard : result.category === 'Top Event' ? DEFINITIONS.topEvent : result.category === 'Threat / Cause' ? DEFINITIONS.threat : null;
    if (result.category) {
      answer.innerHTML = `
        <span class="answer-label">${esc(result.category)}</span>
        <p><strong>“${esc(raw)}”</strong> is most likely a <strong>${esc(result.category)}</strong>.</p>
        <p>${esc(result.why)}</p>
        ${d ? `<div class="tooltip-example"><strong>Definition.</strong> ${esc(d.def)}</div><div class="tooltip-example"><strong>Example.</strong> ${esc(d.example)}</div>` : ''}`;
    } else {
      answer.innerHTML = `
        <span class="answer-label">Not enough information</span>
        <p>${esc(result.why)}</p>
        <p><strong>1.</strong> Is it a normal part of the activity? → Hazard<br>
           <strong>2.</strong> Did we just lose control (no crash yet)? → Top Event<br>
           <strong>3.</strong> Is it a specific condition/failure that causes loss of control? → Threat / Cause<br>
           <strong>4.</strong> Is it the final undesired outcome? → Consequence</p>
        <p class="field-hint">If you mean <em>carrying lithium batteries in baggage</em>, that is normally the <strong>hazard</strong>. A <em>damaged battery</em> is a <strong>threat</strong>. <em>Thermal runaway / battery fire</em> is the <strong>top event</strong>.</p>`;
    }
  }

  function decideWithQuestions() {
    const answer = document.getElementById('guideAnswer');
    if (!answer) return;
    const q1 = document.getElementById('guideQ1')?.value;
    const q2 = document.getElementById('guideQ2')?.value;
    const q3 = document.getElementById('guideQ3')?.value;
    if (!q1 && !q2 && !q3) {
      answer.innerHTML = '<p class="empty-props-text">Answer at least one question above.</p>';
      return;
    }
    let category = null;
    let why = '';
    if (q2 === 'yes') {
      category = 'Top Event';
      why = 'You answered that control was lost but the final outcome has not happened yet — that is the Top Event.';
    } else if (q3 === 'yes') {
      category = 'Threat / Cause';
      why = 'You answered that it is a specific condition or failure driving toward loss of control — that is a Threat / Cause.';
    } else if (q1 === 'yes') {
      category = 'Hazard';
      why = 'You answered that it is a normal part of the activity — that is the Hazard.';
    } else if (q1 === 'no' && q2 === 'no' && q3 === 'no') {
      answer.innerHTML = '<p class="empty-props-text">If all three are “No”, this phrase may not belong on the left side of the bowtie. Try rephrasing it as a normal activity, a loss of control, or a specific cause.</p>';
      return;
    } else {
      answer.innerHTML = '<p class="empty-props-text">Answer more questions, especially Q2 and Q3, to decide.</p>';
      return;
    }
    const d = category === 'Hazard' ? DEFINITIONS.hazard : category === 'Top Event' ? DEFINITIONS.topEvent : DEFINITIONS.threat;
    answer.innerHTML = `
      <span class="answer-label">${esc(category)}</span>
      <p>${esc(why)}</p>
      <div class="tooltip-example"><strong>Definition.</strong> ${esc(d.def)}</div>
      <div class="tooltip-example"><strong>Example.</strong> ${esc(d.example)}</div>`;
  }

  // ------------------------------------------------------------
  // Tooltips
  // ------------------------------------------------------------
  function tooltipHtml(title, def, example) {
    return `
      <div class="tooltip-title">${esc(title)}</div>
      <div class="tooltip-def">${esc(def)}</div>
      ${example ? `<div class="tooltip-example"><strong>Example.</strong> ${esc(example)}</div>` : ''}`;
  }

  function bindTooltips() {
    const tip = document.getElementById('tooltip');
    if (!tip) return;

    function show(html, x, y) {
      tip.innerHTML = html;
      tip.classList.add('show');
      tip.setAttribute('aria-hidden', 'false');
      const pad = 14;
      const rect = tip.getBoundingClientRect();
      let left = x + 16;
      let top = y + 16;
      if (left + rect.width > window.innerWidth - pad) left = x - rect.width - 16;
      if (top + rect.height > window.innerHeight - pad) top = y - rect.height - 16;
      tip.style.left = Math.max(pad, left) + 'px';
      tip.style.top = Math.max(pad, top) + 'px';
    }
    function hide() {
      tip.classList.remove('show');
      tip.setAttribute('aria-hidden', 'true');
    }

    document.addEventListener('mousemove', (e) => {
      if (isDragging) { hide(); return; }
      // Hover over bowtie nodes (SVG)
      const svgNode = e.target.closest && e.target.closest('.node[data-kind]');
      if (svgNode) {
        const kind = svgNode.getAttribute('data-kind');
        const d = DEFINITIONS[kind];
        if (d) { show(tooltipHtml(d.title, d.def, d.example), e.clientX, e.clientY); return; }
      }

      // Hover over palette buttons with definitions
      const defEl = e.target.closest && e.target.closest('[data-def]');
      if (defEl) {
        const d = DEFINITIONS[defEl.getAttribute('data-def')];
        if (d) { show(tooltipHtml(d.title, d.def, d.example), e.clientX, e.clientY); return; }
      }

      // Hover over ARMS matrix cells / axis labels
      const matrixEl = e.target.closest && e.target.closest('[data-matrix-tip]');
      if (matrixEl) {
        const txt = matrixEl.getAttribute('data-matrix-tip') || '';
        const parts = txt.split('\n');
        const title = parts[0] || 'ARMS matrix';
        const def = parts.slice(1).join(' · ');
        show(tooltipHtml(title, def, ''), e.clientX, e.clientY);
        return;
      }

      hide();
    });

    document.addEventListener('mouseleave', hide);
    window.addEventListener('blur', hide);
  }

  // ------------------------------------------------------------
  // Validation Gate Dialog (<dialog>)
  // ------------------------------------------------------------
  let valCtx = null;

  function populateValidationTargetSelect(kind, selectedId) {
    const wrap = document.getElementById('valTargetWrap');
    const labelEl = document.getElementById('valTargetLabel');
    const selectEl = document.getElementById('valTarget');
    if (!wrap || !labelEl || !selectEl) return;

    let options = [];
    if (kind === 'preventionBarrier') {
      labelEl.textContent = 'Attach to threat';
      options = state.threats.map(t => ({ id: t.id, text: t.name }));
    } else if (kind === 'mitigationBarrier') {
      labelEl.textContent = 'Attach to consequence';
      options = state.consequences.map(c => ({ id: c.id, text: c.name }));
    } else if (kind === 'escalationFactor') {
      labelEl.textContent = 'Attach to barrier';
      options = getAllMainBarriers().map(x => ({
        id: x.barrier.id,
        text: `${x.barrier.name} (${x.ownerSide === 'threat' ? 'Prevention' : 'Mitigation'} on ${x.ownerName})`
      }));
    } else if (kind === 'escalationBarrier') {
      labelEl.textContent = 'Attach to escalation factor';
      options = getAllEscalationFactors().map(x => ({
        id: x.factor.id,
        text: `${x.factor.name} (on ${x.barrier.name})`
      }));
    }

    if (options.length === 0) {
      wrap.hidden = true;
      selectEl.innerHTML = '';
      return;
    }

    wrap.hidden = false;
    selectEl.innerHTML = options.map(o =>
      `<option value="${escAttr(o.id)}" ${o.id === selectedId ? 'selected' : ''}>${esc(o.text)}</option>`
    ).join('');
  }

  function renderValidationQuestions(kind, answers) {
    const wrap = document.getElementById('valQuestionsWrap');
    if (!wrap) return;
    const questions = VALIDATION_TESTS[kind] || [];

    wrap.innerHTML = questions.map((q, idx) => {
      const current = answers[q.id] || '';
      const feedbackId = `valQFeedback_${idx}`;
      return `
        <fieldset class="val-question" id="valQFieldset_${idx}" data-qid="${escAttr(q.id)}">
          <legend>${esc(resolveQuestionText(q.text, valCtx?.scope))}</legend>
          <div class="val-q-row">
            <div class="val-radio-group">
              <label class="val-radio-opt" for="valQ_${idx}_yes">
                <input type="radio" id="valQ_${idx}_yes" name="valQ_${idx}" value="yes" ${current === 'yes' ? 'checked' : ''} />
                <span>Yes</span>
              </label>
              <label class="val-radio-opt" for="valQ_${idx}_no">
                <input type="radio" id="valQ_${idx}_no" name="valQ_${idx}" value="no" ${current === 'no' ? 'checked' : ''} />
                <span>No</span>
              </label>
            </div>
            <span class="val-q-badge" id="valQBadge_${idx}" hidden></span>
          </div>
          <div class="val-q-feedback" id="${feedbackId}" hidden></div>
        </fieldset>`;
    }).join('');

    wrap.querySelectorAll('input[type="radio"]').forEach(radio => {
      radio.addEventListener('change', (e) => {
        if (!valCtx) return;
        const fieldset = e.target.closest('fieldset[data-qid]');
        const qid = fieldset?.getAttribute('data-qid');
        if (!qid) return;
        valCtx.answers[qid] = e.target.value;
        valCtx.touchedQuestions.add(qid);
        updateValidationDialogUI();
      });
    });
  }

  function updatePhraseHintUI(kind, rawName) {
    const box = document.getElementById('valPhraseFeedback');
    if (!box) return;
    const trimmed = String(rawName || '').trim();
    if (trimmed.length < 3) {
      box.hidden = true;
      box.textContent = '';
      box.className = 'val-phrase-feedback';
      return;
    }

    const ambiguous = detectAmbiguousTerm(trimmed);
    if (ambiguous) {
      box.hidden = false;
      box.className = 'val-phrase-feedback is-warn';
      box.innerHTML = `<strong>Ambiguous umbrella term:</strong> “${esc(trimmed)}” changes role depending on the diagram’s Hazard and Top Event. Rephrase it by timeline:<div class="umbrella-rephrase">${umbrellaGuidanceHtml(kind, ambiguous)}</div>`;
      return;
    }

    const isitCat = isitUmbrellaFor(trimmed);
    if (isitCat) {
      box.hidden = false;
      box.className = 'val-phrase-feedback is-warn';
      box.innerHTML = `<strong>ISIT umbrella category:</strong> “${esc(trimmed)}” covers ${isitCat.children.length} descriptors across several bowtie roles. Choose a specific descriptor:<div class="umbrella-rephrase">${isitUmbrellaGuidanceHtml(kind, isitCat)}</div>`;
      return;
    }

    const overlap = scopeDuplicateCheck(kind, trimmed, valCtx?.scope);
    if (overlap) {
      box.hidden = false;
      box.className = 'val-phrase-feedback is-warn';
      box.innerHTML = `<strong>Scope conflict:</strong> ${esc(overlap)}`;
      return;
    }

    const expectedCat = expectedCategoryForKind(kind);
    const guess = classifyPhraseResult(trimmed);
    if (expectedCat && guess.category && guess.category !== expectedCat) {
      box.hidden = false;
      box.className = 'val-phrase-feedback is-warn';
      box.innerHTML = `<strong>Heads up:</strong> "${esc(trimmed)}" sounds like a <strong>${esc(guess.category)}</strong> rather than a <strong>${esc(expectedCat)}</strong>. ${esc(guess.why)}`;
      return;
    }
    if (!expectedCat && (guess.category === 'Top Event' || guess.category === 'Consequence')) {
      box.hidden = false;
      box.className = 'val-phrase-feedback is-warn';
      box.innerHTML = `<strong>Heads up:</strong> "${esc(trimmed)}" sounds like a <strong>${esc(guess.category)}</strong> rather than a <strong>${esc(labelForKind(kind))}</strong>. Double-check the questions below.`;
      return;
    }
    if (expectedCat && guess.category === expectedCat) {
      box.hidden = false;
      box.className = 'val-phrase-feedback is-ok';
      box.innerHTML = `<strong>Keyword check:</strong> Phrase aligns with a <strong>${esc(expectedCat)}</strong>. Complete all 5 validation questions below to confirm.`;
      return;
    }
    box.hidden = true;
  }

  function updateValidationDialogUI() {
    if (!valCtx) return;
    const nameInput = document.getElementById('valName');
    const nameErr = document.getElementById('valNameError');
    const scorePill = document.getElementById('valScorePill');
    const scoreBar = document.getElementById('valScoreBar');
    const errorSummary = document.getElementById('valErrorSummary');
    if (!nameInput || !nameErr || !scorePill || !scoreBar) return;

    const rawName = nameInput.value;
    const questions = VALIDATION_TESTS[valCtx.kind] || [];
    const evalRes = evaluateValidation(valCtx.kind, rawName, valCtx.answers, { scope: valCtx.scope });
    updateScopeBanner();

    // Name error shown only after blur/submit (or cleared once fixed)
    const showNameValidation = valCtx.nameBlurred || valCtx.submitAttempted;
    if (showNameValidation && !evalRes.nameCheck.valid) {
      nameInput.classList.add('is-invalid');
      nameInput.classList.remove('is-valid-val');
      nameInput.setAttribute('aria-invalid', 'true');
      nameInput.setAttribute('aria-describedby', 'valNameHint valNameError');
      nameErr.hidden = false;
      nameErr.textContent = 'Error: ' + evalRes.nameCheck.reason;
    } else {
      nameInput.classList.remove('is-invalid');
      nameInput.classList.toggle('is-valid-val', evalRes.nameCheck.valid && (valCtx.nameEdited || valCtx.mode === 'edit'));
      nameInput.setAttribute('aria-invalid', 'false');
      nameInput.setAttribute('aria-describedby', 'valNameHint');
      nameErr.hidden = true;
      nameErr.textContent = '';
    }

    updatePhraseHintUI(valCtx.kind, rawName);

    // Update each question fieldset
    questions.forEach((q, idx) => {
      const fs = document.getElementById(`valQFieldset_${idx}`);
      const badge = document.getElementById(`valQBadge_${idx}`);
      const fb = document.getElementById(`valQFeedback_${idx}`);
      if (!fs || !badge || !fb) return;

      const ans = valCtx.answers[q.id] || '';
      const showQ = valCtx.touchedQuestions.has(q.id) || valCtx.submitAttempted || (valCtx.mode === 'edit' && !!ans);

      fs.classList.remove('is-pass', 'is-fail');
      badge.hidden = true;
      fb.hidden = true;
      fb.className = 'val-q-feedback';

      if (!showQ) return;

      if (!ans) {
        fs.classList.add('is-fail');
        badge.hidden = false;
        badge.className = 'val-q-badge fail';
        badge.textContent = 'Required';
        fb.hidden = false;
        fb.textContent = 'Error: Select Yes or No to validate this criterion.';
      } else if (ans === q.expected) {
        fs.classList.add('is-pass');
        badge.hidden = false;
        badge.className = 'val-q-badge pass';
        badge.textContent = 'Passed';
      } else {
        fs.classList.add('is-fail');
        badge.hidden = false;
        badge.className = 'val-q-badge fail';
        badge.textContent = 'Failed';
        fb.hidden = false;
        fb.textContent = 'Failed: ' + q.failReason;
      }
    });

    // Score pill
    scorePill.textContent = `${evalRes.passedCount} / ${evalRes.total} passed`;
    scorePill.className = 'val-score-pill';
    if (evalRes.valid) scorePill.classList.add('pass');
    else if (evalRes.failedItems.length > 0 || (valCtx.submitAttempted && !evalRes.valid)) scorePill.classList.add('fail');

    // Score bar
    if (evalRes.valid) {
      scoreBar.className = 'val-score-bar pass';
      scoreBar.innerHTML = `<strong>Validated (${evalRes.passedCount}/${evalRes.total}).</strong> This <strong>${esc(labelForKind(valCtx.kind))}</strong> meets all methodology checks and can be saved.`;
    } else if (evalRes.failedItems.length > 0) {
      scoreBar.className = 'val-score-bar fail';
      scoreBar.innerHTML = `<strong>Blocked (${evalRes.failedItems.length} criterion failed).</strong> Fix the highlighted items or choose the matching bowtie element type before continuing.`;
    } else {
      scoreBar.className = 'val-score-bar';
      scoreBar.innerHTML = `Answer all <strong>${evalRes.total}</strong> validation questions (${evalRes.answeredCount}/${evalRes.total} answered) to validate this <strong>${esc(labelForKind(valCtx.kind))}</strong>.`;
    }

    // Error summary only after failed submit attempt
    if (errorSummary) {
      if (valCtx.submitAttempted && !evalRes.valid) {
        const issues = [];
        if (!evalRes.nameCheck.valid) issues.push(`Element name: ${evalRes.nameCheck.reason}`);
        evalRes.failedItems.forEach(item => issues.push(`Question ${item.index + 1} failed: ${item.reason}`));
        evalRes.missingItems.forEach(item => issues.push(`Question ${item.index + 1} is unanswered.`));
        errorSummary.hidden = false;
        errorSummary.innerHTML = `<strong>Cannot save until all checks pass:</strong><ul>${issues.map(i => `<li>${esc(i)}</li>`).join('')}</ul>`;
      } else {
        errorSummary.hidden = true;
        errorSummary.innerHTML = '';
      }
    }

    updateRoleSwitchUI(evalRes, rawName);
  }

  function updateScopeBanner() {
    const banner = document.getElementById('valScopeBanner');
    if (!banner || !valCtx) return;
    const scope = valCtx.scope || {};
    const hz = scope.hazard || (valCtx.mode === 'newDiagram'
      ? '— being defined now —'
      : valCtx.kind === 'hazard' ? '— being redefined —' : '— not defined yet —');
    const te = scope.topEvent || (valCtx.mode === 'newDiagram'
      ? '— to be defined next —'
      : valCtx.kind === 'topEvent' ? '— being redefined —' : '— not defined yet —');
    banner.hidden = false;
    banner.innerHTML = `<span class="val-scope-label">Diagram scope</span>` +
      `<span class="val-scope-item"><strong>Hazard:</strong> ${esc(hz)}</span>` +
      `<span class="val-scope-arrow">→</span>` +
      `<span class="val-scope-item"><strong>Top Event:</strong> ${esc(te)}</span>` +
      `<span class="val-scope-note">Every check is anchored to this scope.</span>`;
  }

  const ROLE_SWITCH_KINDS = [
    'hazard', 'topEvent', 'threat', 'consequence',
    'preventionBarrier', 'mitigationBarrier', 'escalationFactor', 'escalationBarrier'
  ];

  function scoreForKind(kind, answers) {
    const qs = VALIDATION_TESTS[kind] || [];
    return qs.reduce((n, q) => n + (answers[q.id] && answers[q.id] === q.expected ? 1 : 0), 0);
  }

  function rolePriority(kind, name) {
    const phrase = String(name || '').toLowerCase();
    const guessedCategory = classifyPhraseResult(phrase).category;
    const guessedKind = guessedCategory === 'Hazard' ? 'hazard'
      : guessedCategory === 'Top Event' ? 'topEvent'
      : guessedCategory === 'Threat / Cause' ? 'threat'
      : guessedCategory === 'Consequence' ? 'consequence'
      : null;
    let boost = guessedKind === kind ? 2 : 0;
    if (kind === 'consequence' && /injur|assault|crash|collision|damage|death|fatal|hull loss|burn|evacuation/.test(phrase)) boost += 2;
    if (kind === 'topEvent' && /loss of control|uncontrolled|skid|runaway|upset|loss of separation/.test(phrase)) boost += 2;
    if (kind === 'hazard' && /carrying|transport|operat|storag|refuel|handling|service/.test(phrase)) boost += 1;
    return boost;
  }

  function bestRoleSwitch(evalRes, name) {
    if (!valCtx || valCtx.mode === 'newDiagram' || valCtx.mode === 'newTopEvent' || evalRes.valid) return null;
    const currentScore = scoreForKind(valCtx.kind, valCtx.answers);
    const candidates = ROLE_SWITCH_KINDS
      .filter(k => k !== valCtx.kind && !(valCtx.mode === 'edit' && (k === 'hazard' || k === 'topEvent')))
      .map(k => ({ kind: k, score: scoreForKind(k, valCtx.answers), priority: rolePriority(k, name) }))
      .filter(c => c.score >= 4 && c.score > currentScore)
      .sort((a, b) => (b.priority - a.priority) || (b.score - a.score));
    return candidates[0] || null;
  }

  function updateRoleSwitchUI(evalRes, name) {
    const box = document.getElementById('valRoleSwitch');
    if (!box || !valCtx) return;
    const suggestion = bestRoleSwitch(evalRes, name);
    if (!suggestion) {
      box.hidden = true;
      box.innerHTML = '';
      return;
    }
    const nextLabel = labelForKind(suggestion.kind);
    const scopeNote = valCtx.mode === 'add' && (suggestion.kind === 'hazard' || suggestion.kind === 'topEvent')
      ? ' This updates the active diagram scope.' : '';
    box.hidden = false;
    box.innerHTML = `<div class="val-role-switch-inner">
      <div class="val-role-switch-copy"><strong>Possible type mismatch.</strong> Your answers describe a <strong>${esc(nextLabel)}</strong>, not a ${esc(labelForKind(valCtx.kind))}. Switch before saving.</div>
      <button type="button" class="btn btn-role-switch" data-role-switch-kind="${escAttr(suggestion.kind)}">Switch to ${esc(nextLabel)}</button>
      <div class="val-role-switch-hint">The name and description are kept; you will answer the ${esc(nextLabel)} checklist.${esc(scopeNote)}</div>
    </div>`;
  }

  function pickDefaultTargetId(kind) {
    if (kind === 'preventionBarrier') return state.threats[0]?.id || null;
    if (kind === 'mitigationBarrier') return state.consequences[0]?.id || null;
    if (kind === 'escalationFactor') return getAllMainBarriers()[0]?.barrier.id || null;
    if (kind === 'escalationBarrier') return getAllEscalationFactors()[0]?.factor.id || null;
    return null;
  }

  function applyRoleSwitch(newKind) {
    if (!valCtx || !VALIDATION_TESTS[newKind] || valCtx.mode === 'newDiagram' || valCtx.mode === 'newTopEvent') return;
    const nameInput = document.getElementById('valName');
    const descInput = document.getElementById('valDesc');
    const name = String(nameInput?.value || '').trim();
    const desc = String(descInput?.value || '').trim();

    if (valCtx.mode === 'edit') {
      if (newKind === 'hazard' || newKind === 'topEvent') {
        toast('Hazard and Top Event are diagram scope; reclassify Threats, Consequences or Barriers only.');
        return;
      }
      const sel = findSelected();
      if (!sel || sel.kind === newKind) return;
      const oldLabel = labelForKind(sel.kind);
      removeSelectedElementRaw(sel);
      const ok = createValidatedElement(newKind, name, desc, null, pickDefaultTargetId(newKind));
      if (!ok) { toast(`No valid parent is available for a ${labelForKind(newKind)}.`); return; }
      pushHistory();
      render();
      openValidationDialog({
        mode: 'edit',
        kind: newKind,
        prefill: { name, desc },
        scope: { hazard: state.hazard.name, topEvent: state.topEvent.name }
      });
      toast(`Switched ${oldLabel.toLowerCase()} to ${labelForKind(newKind).toLowerCase()} — answer its checklist`);
      return;
    }

    // Add mode: keep the typed phrase, reset the rubric for the new type.
    const scope = { ...(valCtx.scope || {}) };
    if (newKind === 'hazard' || newKind === 'topEvent') {
      scope[newKind === 'hazard' ? 'hazard' : 'topEvent'] = '';
    }
    valCtx.kind = newKind;
    valCtx.scope = scope;
    valCtx.answers = {};
    valCtx.touchedQuestions = new Set();
    valCtx.submitAttempted = false;
    valCtx.nameBlurred = false;
    valCtx.nameEdited = true;
    valCtx.targetId = pickDefaultTargetId(newKind);
    updateValidationDialogChrome();
    populateValidationTargetSelect(newKind, valCtx.targetId);
    renderValidationQuestions(newKind, valCtx.answers);
    if (nameInput) nameInput.value = name;
    if (descInput) descInput.value = desc;
    updateValidationDialogUI();
    toast(`Switched to ${labelForKind(newKind)} — answer its 5 checks`);
  }

  function scopeForDialog(mode, step, opts) {
    if (mode === 'newDiagram') {
      return {
        hazard: step === 2 ? (opts.draftDiagram?.hazard?.name || '') : '',
        topEvent: ''
      };
    }
    if (mode === 'newTopEvent') {
      const g = opts.groupId ? getHazardGroup(opts.groupId) : null;
      return {
        hazard: g?.hazard?.name || opts.scope?.hazard || state?.hazard?.name || '',
        topEvent: ''
      };
    }
    return {
      hazard: state?.hazard?.name || '',
      topEvent: state?.topEvent?.name || ''
    };
  }

  function updateValidationDialogChrome() {
    if (!valCtx) return;
    const mode = valCtx.mode;
    const step = valCtx.step;
    const kind = valCtx.kind;
    const pill = document.getElementById('valKindPill');
    const title = document.getElementById('valDialogTitle');
    const subtitle = document.getElementById('valDialogSubtitle');
    const stepBanner = document.getElementById('valStepBanner');
    const backBtn = document.getElementById('btnBackValDialog');
    const submitBtn = document.getElementById('btnSubmitValDialog');

    const kindLabel = labelForKind(kind);
    if (pill) {
      pill.textContent = kindLabel;
      pill.style.background = badgeBg(kind);
      pill.style.color = badgeColor(kind);
    }

    if (mode === 'newTopEvent') {
      const hazardName = valCtx.scope?.hazard || getHazardGroup(valCtx.groupId)?.hazard?.name || state?.hazard?.name || '';
      if (stepBanner) {
        stepBanner.hidden = false;
        stepBanner.textContent = `Same hazard: “${hazardName}”. Add a different Top Event to create another bowtie in this hazard group.`;
      }
      if (backBtn) backBtn.hidden = true;
      if (title) title.textContent = 'Validate New Top Event (same hazard)';
      if (subtitle) subtitle.textContent = 'This creates a new bowtie that shares the same Hazard but has a different Top Event. Validate the Top Event (5 questions).';
      if (submitBtn) submitBtn.textContent = 'Validate & Create Top Event';
    } else if (mode === 'newDiagram') {
      if (stepBanner) {
        stepBanner.hidden = false;
        stepBanner.textContent = step === 1
          ? 'New Diagram — Step 1 of 2: Define & validate the Hazard'
          : `New Diagram — Step 2 of 2: Define & validate the Top Event (for Hazard: "${valCtx.draftDiagram?.hazard?.name || ''}")`;
      }
      if (backBtn) backBtn.hidden = (step === 1);
      if (title) title.textContent = step === 1 ? 'Validate New Diagram Hazard' : 'Validate New Diagram Top Event';
      if (subtitle) subtitle.textContent = 'Every new diagram requires a validated Hazard and Top Event (5 questions each).';
      if (submitBtn) submitBtn.textContent = step === 1 ? 'Validate Hazard & Continue' : 'Validate & Create Diagram';
    } else if (mode === 'edit') {
      if (stepBanner) stepBanner.hidden = true;
      if (backBtn) backBtn.hidden = true;
      if (title) title.textContent = `Validate ${kindLabel}`;
      if (subtitle) subtitle.textContent = `Any name change or unvalidated ${kindLabel.toLowerCase()} must pass all 5 validation questions.`;
      if (submitBtn) submitBtn.textContent = 'Save Validated Element';
    } else {
      if (stepBanner) stepBanner.hidden = true;
      if (backBtn) backBtn.hidden = true;
      if (title) title.textContent = `Validate & Add ${kindLabel}`;
      if (subtitle) subtitle.textContent = `Answer all 5 questions honestly to verify this belongs as a ${kindLabel}. Checks are anchored to the diagram scope above.`;
      if (submitBtn) submitBtn.textContent = `Add Validated ${kindLabel}`;
    }
  }

  function openValidationDialog(opts) {
    const dialog = document.getElementById('validationDialog');
    if (!dialog) return;

    const mode = opts.mode || 'add';
    const step = opts.step || 1;
    const kind = opts.kind;

    let initialName = opts.prefill?.name || '';
    let initialDesc = opts.prefill?.desc || '';
    let initialAnswers = opts.initialAnswers || {};

    if (mode === 'edit') {
      const sel = findSelected();
      if (!sel || sel.kind !== kind) return;
      if (!opts.prefill) initialName = sel.item.name || '';
      if (!opts.prefill) initialDesc = sel.item.description || '';
      if (!opts.initialAnswers) initialAnswers = { ...(sel.item.validation?.answers || {}) };
    } else if (mode === 'newDiagram' && opts.draftDiagram) {
      const draftObj = step === 1 ? opts.draftDiagram.hazard : opts.draftDiagram.topEvent;
      if (draftObj) {
        initialName = draftObj.name || '';
        initialDesc = draftObj.description || '';
        initialAnswers = { ...(draftObj.answers || {}) };
      }
    }

    valCtx = {
      mode,
      step,
      kind,
      targetId: opts.targetId || null,
      draftDiagram: opts.draftDiagram || null,
      groupId: opts.groupId || null,
      scope: opts.scope || scopeForDialog(mode, step, opts),
      nameEdited: false,
      nameBlurred: false,
      submitAttempted: false,
      touchedQuestions: new Set(Object.keys(initialAnswers)),
      answers: initialAnswers
    };

    const nameInput = document.getElementById('valName');
    const descInput = document.getElementById('valDesc');
    const kindLabel = labelForKind(kind);

    updateValidationDialogChrome();

    if (mode === 'add') {
      populateValidationTargetSelect(kind, valCtx.targetId);
    } else {
      const targetWrap = document.getElementById('valTargetWrap');
      if (targetWrap) targetWrap.hidden = true;
    }

    if (nameInput) {
      nameInput.value = initialName;
      nameInput.placeholder = `Enter a specific ${kindLabel.toLowerCase()}...`;
    }
    if (descInput) descInput.value = initialDesc;

    renderValidationQuestions(kind, valCtx.answers);
    updateValidationDialogUI();

    if (!dialog.open) dialog.showModal();
    requestAnimationFrame(() => {
      if (nameInput) {
        nameInput.focus();
        if (mode === 'edit') nameInput.select();
      }
    });
  }

  function createValidatedElement(kind, name, desc, validationRecord, targetId) {
    if (kind === 'hazard') {
      state.hazard.name = name;
      state.hazard.description = desc;
      if (validationRecord) state.hazard.validation = validationRecord;
      state.name = name;
      selection = { kind: 'hazard', id: state.hazard.id };
      return { ok: true };
    }
    if (kind === 'topEvent') {
      state.topEvent.name = name;
      state.topEvent.description = desc;
      if (validationRecord) state.topEvent.validation = validationRecord;
      selection = { kind: 'topEvent', id: state.topEvent.id };
      return { ok: true };
    }
    if (kind === 'threat') {
      const t = makeThreat(name);
      t.description = desc;
      if (validationRecord) t.validation = validationRecord;
      state.threats.push(t);
      selection = { kind: 'threat', id: t.id };
      return { ok: true };
    }
    if (kind === 'consequence') {
      const c = makeConsequence(name);
      c.description = desc;
      if (validationRecord) c.validation = validationRecord;
      state.consequences.push(c);
      selection = { kind: 'consequence', id: c.id };
      return { ok: true };
    }
    if (kind === 'preventionBarrier') {
      const threat = findThreat(targetId) || state.threats[0];
      if (!threat) return { ok: false, error: 'Add and validate a Threat first.' };
      const b = makeBarrier(name);
      b.description = desc;
      if (validationRecord) b.validation = validationRecord;
      threat.barriers.push(b);
      selection = { kind: 'preventionBarrier', id: b.id, threatId: threat.id };
      return { ok: true };
    }
    if (kind === 'mitigationBarrier') {
      const cons = findConsequence(targetId) || state.consequences[0];
      if (!cons) return { ok: false, error: 'Add and validate a Consequence first.' };
      const b = makeBarrier(name);
      b.description = desc;
      if (validationRecord) b.validation = validationRecord;
      cons.barriers.push(b);
      selection = { kind: 'mitigationBarrier', id: b.id, consequenceId: cons.id };
      return { ok: true };
    }
    if (kind === 'escalationFactor') {
      const loc = locateBarrier(targetId);
      if (!loc) return { ok: false, error: 'Add and validate a Barrier first.' };
      const ef = makeEscalationFactor(name);
      ef.description = desc;
      if (validationRecord) ef.validation = validationRecord;
      loc.barrier.escalationFactors.push(ef);
      selection = { kind: 'escalationFactor', id: ef.id };
      return { ok: true };
    }
    if (kind === 'escalationBarrier') {
      const loc = locateEscalationFactor(targetId);
      if (!loc) return { ok: false, error: 'Add and validate an Escalation Factor first.' };
      const eb = makeBarrier(name);
      eb.description = desc;
      if (validationRecord) eb.validation = validationRecord;
      loc.factor.barriers.push(eb);
      selection = { kind: 'escalationBarrier', id: eb.id };
      return { ok: true };
    }
    return { ok: false, error: 'Unsupported element type.' };
  }

  function handleValidationSubmit(e) {
    e.preventDefault();
    if (!valCtx) return;

    const dialog = document.getElementById('validationDialog');
    const nameInput = document.getElementById('valName');
    const descInput = document.getElementById('valDesc');
    const targetSelect = document.getElementById('valTarget');

    valCtx.submitAttempted = true;
    valCtx.nameBlurred = true;

    const name = String(nameInput?.value || '').trim();
    const desc = String(descInput?.value || '').trim();
    const evalRes = evaluateValidation(valCtx.kind, name, valCtx.answers, { scope: valCtx.scope });

    updateValidationDialogUI();

    if (!evalRes.valid) {
      if (!evalRes.nameCheck.valid && nameInput) {
        nameInput.focus();
        return;
      }
      const firstBadIdx = evalRes.failedItems[0]?.index ?? evalRes.missingItems[0]?.index ?? 0;
      const firstRadio = document.getElementById(`valQ_${firstBadIdx}_yes`);
      if (firstRadio) firstRadio.focus();
      return;
    }

    const validationRecord = buildValidationRecord(valCtx.kind, name, valCtx.answers, { scope: valCtx.scope });

    if (valCtx.mode === 'newTopEvent') {
      const group = getHazardGroup(valCtx.groupId) || ensureGroupForDiagram(state);
      syncHazardToGroup(state);
      const hz = group?.hazard || state.hazard || { name: 'Hazard', description: '' };
      const d = {
        id: uid('dia'),
        version: 3,
        groupId: group ? group.id : null,
        name: name,
        layoutOverrides: {},
        hazard: {
          id: uid('haz'),
          name: hz.name || state.hazard?.name || 'Hazard',
          description: hz.description || '',
          eliminationNote: hz.eliminationNote || '',
          substitutionNote: hz.substitutionNote || '',
          validation: (state?.hazard?.validation && (state.hazard.name || '') === (hz.name || state.hazard?.name || ''))
            ? deepClone(state.hazard.validation)
            : { validated: true, validatedAt: new Date().toISOString(), kind: 'hazard', name: hz.name || 'Hazard', answers: {}, scope: { hazard: hz.name || '', topEvent: '' }, method: 'inherited-group-hazard' }
        },
        topEvent: { id: uid('te'), name, description: desc, validation: validationRecord },
        threats: [],
        consequences: []
      };
      normalizeDiagram(d);
      // Insert after last diagram in same group (keeps group contiguous in selector/report).
      const groupDiagrams = diagramsInGroup(group?.id);
      let insertAt = project.diagrams.length;
      if (groupDiagrams.length > 0) {
        const lastInGroup = groupDiagrams[groupDiagrams.length - 1];
        const idx = project.diagrams.findIndex(x => x.id === lastInGroup.id);
        if (idx >= 0) insertAt = idx + 1;
      }
      project.diagrams.splice(insertAt, 0, d);
      project.activeDiagramId = d.id;
      syncStateRef();
      selection = { kind: 'topEvent', id: state.topEvent.id };
      pushHistory();
      valCtx = null;
      dialog?.close('validated');
      render();
      fitToScreen();
      toast('Top event added under same hazard');
      return;
    }

    if (valCtx.mode === 'newDiagram') {
      if (valCtx.step === 1) {
        valCtx.draftDiagram.hazard = { name, description: desc, answers: { ...valCtx.answers }, validation: validationRecord };
        openValidationDialog({
          mode: 'newDiagram',
          step: 2,
          kind: 'topEvent',
          draftDiagram: valCtx.draftDiagram
        });
        return;
      }
      const hz = valCtx.draftDiagram.hazard;
      const d = {
        id: uid('dia'),
        version: 3,
        groupId: null,
        name: hz.name,
        hazard: { id: uid('haz'), name: hz.name, description: hz.description, validation: hz.validation },
        topEvent: { id: uid('te'), name, description: desc, validation: validationRecord },
        threats: [],
        consequences: []
      };
      project.diagrams.push(d);
      project.activeDiagramId = d.id;
      syncStateRef();
      selection = { kind: 'topEvent', id: state.topEvent.id };
      pushHistory();
      valCtx = null;
      dialog?.close('validated');
      render();
      fitToScreen();
      toast('Validated diagram created');
      return;
    }

    if (valCtx.mode === 'edit') {
      const sel = findSelected();
      if (sel && sel.kind === valCtx.kind) {
        sel.item.name = name;
        sel.item.description = desc;
        sel.item.validation = validationRecord;
        if (sel.kind === 'hazard') syncHazardToGroup(state);
        normalizeDiagram(state);
        pushHistory();
        valCtx = null;
        dialog?.close('validated');
        render();
        toast(`${labelForKind(sel.kind)} validated & saved`);
      }
      return;
    }

    // Mode: add (including role-switched Hazard / Top Event updates)
    const chosenTargetId = (!document.getElementById('valTargetWrap')?.hidden && targetSelect?.value)
      ? targetSelect.value
      : valCtx.targetId;

    const created = createValidatedElement(valCtx.kind, name, desc, validationRecord, chosenTargetId);
    if (!created.ok) {
      toast(created.error || 'Cannot add this element.');
      return;
    }

    const addedLabel = labelForKind(valCtx.kind);
    pushHistory();
    valCtx = null;
    dialog?.close('validated');
    render();
    toast(`${addedLabel} validated & added`);
  }

  function bindValidationDialog() {
    const dialog = document.getElementById('validationDialog');
    const form = document.getElementById('valForm');
    const nameInput = document.getElementById('valName');
    const closeBtn = document.getElementById('btnCloseValDialog');
    const cancelBtn = document.getElementById('btnCancelValDialog');
    const backBtn = document.getElementById('btnBackValDialog');
    if (!dialog || !form) return;

    form.addEventListener('submit', handleValidationSubmit);

    const roleSwitchBox = document.getElementById('valRoleSwitch');
    if (roleSwitchBox) {
      roleSwitchBox.addEventListener('click', (e) => {
        const btn = e.target.closest('[data-role-switch-kind]');
        if (!btn) return;
        e.preventDefault();
        applyRoleSwitch(btn.getAttribute('data-role-switch-kind'));
      });
    }

    if (nameInput) {
      nameInput.addEventListener('input', () => {
        if (!valCtx) return;
        valCtx.nameEdited = true;
        updateValidationDialogUI();
      });
      nameInput.addEventListener('blur', () => {
        if (!valCtx || !valCtx.nameEdited) return;
        valCtx.nameBlurred = true;
        updateValidationDialogUI();
      });
    }

    const closeCancel = () => {
      valCtx = null;
      dialog.close('cancel');
    };
    if (closeBtn) closeBtn.addEventListener('click', closeCancel);
    if (cancelBtn) cancelBtn.addEventListener('click', closeCancel);
    if (backBtn) {
      backBtn.addEventListener('click', () => {
        if (!valCtx || valCtx.mode !== 'newDiagram') return;
        openValidationDialog({
          mode: 'newDiagram',
          step: 1,
          kind: 'hazard',
          draftDiagram: valCtx.draftDiagram
        });
      });
    }

    dialog.addEventListener('close', () => {
      dialog.returnValue = '';
      valCtx = null;
    });
  }

  // ------------------------------------------------------------
  // Init
  // ------------------------------------------------------------
  function init() {
    bindEvents();
    bindValidationDialog();
    bindTooltips();
    normalizeProject(project);
    syncStateRef();
    history.stack = [];
    history.index = -1;
    pushHistory();
    render();
    renderIsitResults();
    // Fit after first render so layout is visible nicely
    requestAnimationFrame(() => {
      fitToScreen();
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', init);
  } else {
    init();
  }

})();
