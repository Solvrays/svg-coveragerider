import { NextRequest, NextResponse } from 'next/server';
import { WRITING_AGENTS } from '@/lib/data/writing-agents';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const level = searchParams.get('level');

    let data = [...WRITING_AGENTS];

    if (status) {
      data = data.filter(a => a.status === status);
    }
    if (level) {
      data = data.filter(a => a.level === level);
    }

    return NextResponse.json({ data, total: data.length });
  } catch (error) {
    console.error('GET /api/writing-agents failed:', error);
    return NextResponse.json({ error: 'Failed to fetch writing agents' }, { status: 500 });
  }
}
