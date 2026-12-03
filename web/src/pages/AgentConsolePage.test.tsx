import { screen, waitFor, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { renderApp } from '../test/renderApp';

function stubClipboard() {
  const writeText = vi.fn().mockResolvedValue(undefined);
  Object.defineProperty(navigator, 'clipboard', { value: { writeText }, configurable: true });
  return writeText;
}

describe('AgentConsolePage (AI Experts)', () => {
  it('is reachable from the sidebar and lists every agent', () => {
    renderApp('/ai-experts');
    expect(screen.getByRole('link', { name: /AI Experts/ })).toHaveAttribute('href', '/ai-experts');
    const list = screen.getByRole('complementary', { name: 'Expert agents' });
    expect(within(list).getAllByRole('listitem')).toHaveLength(18);
    expect(within(list).getByRole('button', { name: /Sofia/ })).toBeInTheDocument();
  });

  it('defaults to the orchestrator in Ask the Whole Team mode and states that no AI runs locally', async () => {
    renderApp('/ai-experts');
    expect(screen.getByRole('heading', { level: 2, name: /Ask the Whole Team/ })).toBeInTheDocument();
    expect(screen.getAllByText(/Local AI engine: not installed in this version/)[0]).toBeInTheDocument();
    await waitFor(() => expect(screen.getAllByText(/WebGPU is not available/)[0]).toBeInTheDocument());
  });

  it('shows the selected agent profile with model, personality, skills and knowledge folder', async () => {
    renderApp('/ai-experts?agent=mro-specialist');
    expect(screen.getByRole('heading', { level: 2, name: /Kenji · MRO/ })).toBeInTheDocument();
    expect(screen.getByText(/Sonnet — high-volume specialist work/)).toBeInTheDocument();
    expect(screen.getByText(/patient, detail-loving repair planner/)).toBeInTheDocument();
    await userEvent.click(screen.getByText(/^Skills \(/));
    expect(screen.getByRole('link', { name: /^mro-repair-lifecycle/ })).toHaveAttribute('href', expect.stringContaining('.claude/skills/mro-repair-lifecycle/SKILL.md'));
    expect(screen.getByRole('link', { name: /knowledge\/mro-specialist\// })).toBeInTheDocument();
  });

  it('fills a suggested question and copies a real Claude Code command', async () => {
    const writeText = stubClipboard();
    renderApp('/ai-experts?agent=procurement-specialist');
    const copyBtn = screen.getByRole('button', { name: /Copy Claude Code command/ });
    expect(copyBtn).toBeDisabled();
    await userEvent.click(screen.getByRole('button', { name: /compare three quotes/ }));
    expect(copyBtn).toBeEnabled();
    await userEvent.click(copyBtn);
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^claude --agent procurement-specialist 'How should an AOG buyer/));
    expect(screen.getByText(/claude --agent procurement-specialist/, { selector: 'code' })).toBeInTheDocument();
  });

  it('switches to the agent picked in the sidebar', async () => {
    renderApp('/ai-experts');
    await userEvent.click(screen.getByRole('button', { name: /Zara/ }));
    expect(screen.getByRole('heading', { level: 2, name: /Ask Zara/ })).toBeInTheDocument();
  });

  it('Create New Agent rejects duplicates and builds a meta-agent request', async () => {
    const writeText = stubClipboard();
    renderApp('/ai-experts');
    await userEvent.click(screen.getByRole('button', { name: /Create New Agent/ }));
    await userEvent.type(screen.getByLabelText('Agent id'), 'qa-tester');
    expect(screen.getByText(/already exists/)).toBeInTheDocument();
    await userEvent.clear(screen.getByLabelText('Agent id'));
    await userEvent.type(screen.getByLabelText('Agent id'), 'technical-writer');
    await userEvent.type(screen.getByLabelText('Persona first name'), 'Tess');
    await userEvent.type(screen.getByLabelText('Role'), 'Technical Writer');
    await userEvent.type(screen.getByLabelText('Purpose and responsibilities'), 'Writes user help pages for each module.');
    await userEvent.click(screen.getByRole('button', { name: /Copy create-agent command/ }));
    expect(writeText).toHaveBeenCalledWith(expect.stringMatching(/^claude --agent meta-agent 'Create a new AeroTrack project subagent "technical-writer"/));
  });
});
