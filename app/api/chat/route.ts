import { NextResponse } from 'next/server';

type HistoryMessage = {
  id?: string;
  role: 'user' | 'agent';
  content: string;
};

type Intent =
  | 'greeting'
  | 'question'
  | 'task'
  | 'brainstorm'
  | 'summary'
  | 'fallback';

type Tone = 'supportive' | 'analytical' | 'creative' | 'neutral';

interface AgentMeta {
  tone: Tone;
  intent: Intent;
  confidence: number;
}

interface AgentOutput {
  message: string;
  meta: AgentMeta;
}

function detectIntent(prompt: string): Intent {
  const text = prompt.toLowerCase();

  if (/\b(hello|hi|hey|good\s*(morning|afternoon|evening))\b/.test(text)) {
    return 'greeting';
  }

  if (/\b(plan|step|organize|roadmap|strategy|how to)\b/.test(text)) {
    return 'task';
  }

  if (/\bidea|brainstorm|creative|suggest\b/.test(text)) {
    return 'brainstorm';
  }

  if (/\bsummary|summarize|recap\b/.test(text)) {
    return 'summary';
  }

  if (/\?$/.test(text) || /(who|what|where|when|why|how)\b/.test(text)) {
    return 'question';
  }

  return 'fallback';
}

function craftResponse(prompt: string, history: HistoryMessage[] = []): AgentOutput {
  const intent = detectIntent(prompt);
  const context = history.slice(-6).map((item) => `${item.role === 'agent' ? 'Agent' : 'User'}: ${item.content}`);
  const tone: Record<Intent, Tone> = {
    greeting: 'supportive',
    question: 'analytical',
    task: 'analytical',
    brainstorm: 'creative',
    summary: 'supportive',
    fallback: 'neutral'
  };

  let confidence = 0.6;
  let reply = '';

  switch (intent) {
    case 'greeting':
      confidence = 0.9;
      reply =
        "Hey there! I'm here to help—share a goal, a question, or a task you're working through and we'll tackle it together.";
      break;
    case 'task':
      confidence = 0.75;
      reply = buildTaskPlan(prompt);
      break;
    case 'brainstorm':
      confidence = 0.8;
      reply = buildBrainstorm(prompt);
      break;
    case 'summary':
      confidence = 0.65;
      reply = summarizeContext(context, prompt);
      break;
    case 'question':
      confidence = 0.7;
      reply = answerQuestion(prompt);
      break;
    default:
      reply =
        "I'm ready when you are! Let me know what you'd like to accomplish and I'll share concrete steps or ideas.";
      break;
  }

  return {
    message: reply,
    meta: {
      tone: tone[intent],
      intent,
      confidence
    }
  };
}

function buildTaskPlan(prompt: string): string {
  const objective = prompt.replace(/(^plan\s*|^give\s*me\s*|i\s*need\s*|can\s*you\s*)/gi, '').trim();
  const steps = [
    'Clarify the exact outcome you want and any constraints that matter.',
    'Break the work into 3-5 digestible milestones to maintain momentum.',
    'Assign owners or tools for each milestone and define “done”.',
    'Preview likely blockers and prepare mitigation or decision points.',
    'Set a quick feedback loop—calendar reminder, status doc, or check-in—to keep things on track.'
  ];

  const header = objective
    ? `Here’s a focused plan to get "${objective}" moving:`
    : "Here’s a focused plan to help you move forward:";

  return [header, '', ...steps.map((step, index) => `${index + 1}. ${step}`), '',
    'Let me know what piece you want to dive deeper into and I’ll expand with templates or examples.'
  ].join('\n');
}

function buildBrainstorm(prompt: string): string {
  const topic = prompt.replace(/brainstorm|ideas?|creative|suggest(ions)?/gi, '').trim();
  const angles = [
    'A practical, low-lift option that gets something shipped quickly.',
    'A bold experiment that could differentiate you if it lands.',
    'A collaborative angle that invites partners or community input.',
    'A data-informed spin that proves traction early.',
    'A delightful surprise that makes people talk about it.'
  ];

  const intro =
    topic.length > 3 ? `Let’s explore a few directions for ${topic}:` : 'Let’s explore a few creative angles:';

  return [
    intro,
    '',
    ...angles.map((angle, index) => `• Idea ${index + 1}: ${angle}`),
    '',
    'Which direction feels closest to what you need? I can flesh it out into a lightweight plan or script next.'
  ].join('\n');
}

function summarizeContext(context: string[], prompt: string): string {
  const lastUserInputs = context.filter((line) => line.startsWith('User:')).slice(-3);
  const keyPoints = lastUserInputs.length
    ? lastUserInputs.map((item, index) => `${index + 1}. ${item.replace('User: ', '')}`)
    : ['Not seeing recent user notes to summarize—want to share a bit more context?'];

  return [
    'Here’s the quick recap based on what I have:',
    '',
    ...keyPoints,
    '',
    `If you need a different angle (timeline, blockers, next steps), just say the word and I’ll shift the summary for "${prompt}".`
  ].join('\n');
}

function answerQuestion(prompt: string): string {
  const templates: Array<{ pattern: RegExp; response: string }> = [
    {
      pattern: /\bhow\b.*\b(start|begin)\b/,
      response:
        'Start by defining the outcome, collect the smallest set of resources you need, and timebox a first iteration so you can learn quickly.'
    },
    {
      pattern: /\bwhat\b.*\btools?\b/,
      response:
        'Pick tools that lower friction. For collaboration, a shared doc or project board is enough until complexity grows.'
    },
    {
      pattern: /\bwhen\b.*\blaunch\b/,
      response:
        'Target the earliest launch that delivers core value. Ship a thin slice, gather signal, and expand with what you learn.'
    }
  ];

  const match = templates.find((template) => template.pattern.test(prompt.toLowerCase()));
  if (match) {
    return `${match.response}\n\nWant a tailored walkthrough? Give me a bit more context.`;
  }

  return [
    'Here’s how I would tackle that:',
    '',
    '1. Reframe the question in terms of the outcome you want.',
    '2. List the key constraints or dependencies you’re juggling.',
    '3. Outline the next 1-2 moves you could make in the next 24 hours.',
    '',
    'Share more details and I’ll fill in specifics or draft the artifacts you need.'
  ].join('\n');
}

export async function POST(request: Request) {
  try {
    const body = await request.json();
    const prompt: string = body?.prompt ?? '';
    const history: HistoryMessage[] = Array.isArray(body?.history) ? body.history : [];

    if (!prompt || typeof prompt !== 'string') {
      return NextResponse.json({ error: 'Invalid prompt' }, { status: 400 });
    }

    const output = craftResponse(prompt, history);
    return NextResponse.json(output);
  } catch (error) {
    console.error('Chat API error', error);
    return NextResponse.json({ error: 'Unexpected server error' }, { status: 500 });
  }
}
