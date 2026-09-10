/**
 * Writing-agent registry.
 *
 * Mirrors the producer hierarchy of the carrier's external compensation model
 * (AGT -> SAG -> FM -> GA -> MGA -> IMO). `agentId` is the join key used by
 * `Policy.writingAgentId` in comp-demo-data.ts and by the downstream
 * compensation system that consumes our lifecycle webhooks.
 */

import { WritingAgent } from '../types';

export const WRITING_AGENTS: WritingAgent[] = [
  { agentId: 'A100', name: 'Sarah Mitchell', agency: 'Meridian LTC Group', level: 'AGT', uplineAgentId: 'A200', state: 'NC', status: 'Active' },
  { agentId: 'A101', name: 'Maria Gonzalez', agency: 'Meridian Life & Health', level: 'AGT', uplineAgentId: 'A200', state: 'SC', status: 'Active' },
  { agentId: 'A102', name: 'James Carter', agency: 'Meridian Advisors', level: 'SAG', uplineAgentId: 'A201', state: 'VA', status: 'Active' },
  { agentId: 'A103', name: 'Michael Thompson', agency: 'Summit Financial Partners', level: 'SAG', uplineAgentId: 'A201', state: 'MD', status: 'Active' },
  { agentId: 'A104', name: 'Diana Pruitt', agency: 'Evergreen Memorial', level: 'AGT', uplineAgentId: 'A200', state: 'FL', status: 'Active' },
  { agentId: 'A105', name: 'Brandon Chen', agency: 'Serenity Gardens', level: 'AGT', uplineAgentId: 'A200', state: 'GA', status: 'Active' },
  { agentId: 'A200', name: 'Jennifer Whitfield', agency: 'Meridian Field Management', level: 'FM', uplineAgentId: 'A300', state: 'NC', status: 'Active' },
  { agentId: 'A201', name: 'David Rodriguez', agency: 'Summit Field Management', level: 'FM', uplineAgentId: 'A300', state: 'VA', status: 'Active' },
  { agentId: 'A300', name: 'Amanda Foster', agency: 'Atlas Brokerage Group', level: 'GA', uplineAgentId: 'A400', state: 'NY', status: 'Active' },
  { agentId: 'A301', name: 'Sarah Chen', agency: 'Atlas Brokerage Group', level: 'GA', uplineAgentId: 'A400', state: 'PA', status: 'Active' },
  { agentId: 'A400', name: 'Katherine Alvarez', agency: 'Meridian Insurance Group', level: 'MGA', uplineAgentId: 'A500', state: 'TX', status: 'Active' },
  { agentId: 'A500', name: 'Apex IMO', agency: 'Apex IMO', level: 'IMO', uplineAgentId: null, state: 'DE', status: 'Active' },
];

export const getWritingAgent = (agentId: string): WritingAgent | undefined =>
  WRITING_AGENTS.find(a => a.agentId === agentId);

/** "A301 · Sarah Chen · GA · Atlas Brokerage Group" — used by pickers. */
export const formatWritingAgentLabel = (agent: WritingAgent): string =>
  `${agent.agentId} · ${agent.name} · ${agent.level} · ${agent.agency}`;
