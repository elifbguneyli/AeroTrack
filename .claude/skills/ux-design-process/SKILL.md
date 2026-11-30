---
name: ux-design-process
description: "AeroTrack UX process and artifacts: personas from roles, journey maps, information architecture, wireframe and screen-spec templates, usability heuristics. Use when designing or reviewing user experience."
---
# UX design process

1. **Personas** from docs/10 §2 roles (requester, buyer, repair coordinator, logistics, receiving inspector,
   quality, manager, admin): goals, pains (docs/08), key tasks, frequency, device.
2. **Journeys** for the docs/11 scenario per persona: steps, touchpoints, emotions, pain points, opportunities.
3. **Information architecture**: navigation, page inventory, object model (what objects users see).
4. **Screen spec template**
```
Screen: <name>   Roles: <…>   Stories: <US IDs>
Purpose: <one line>
Layout (ASCII wireframe)
Components & data fields (source entity.field)
States: empty | loading | error | overdue | read-only
Actions & permissions
Validation & messages (guardrail-compliant wording)
Accessibility notes
```
5. **Heuristic review** (Nielsen 10) + task-time check for the AOG path (target: raise AOG → RFQ sent < 2 min).
Hand screen specs to frontend-developer; wording reviewed by aviation-domain-expert.
