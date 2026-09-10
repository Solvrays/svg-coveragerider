import { NextRequest, NextResponse } from 'next/server';
import { getPolicies, createPolicy, generatePolicyNumber } from '@/lib/services/mockDataService';
import { emitPolicyEvent } from '@/lib/services/eventPublisher';
import { getWritingAgent } from '@/lib/data/writing-agents';
import { Policy, PolicyEvent } from '@/lib/types';

export async function GET(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const status = searchParams.get('status');
    const policyType = searchParams.get('policyType');
    const policyholderId = searchParams.get('policyholderId');

    let data = getPolicies();

    if (status) {
      data = data.filter(p => p.status === status);
    }
    if (policyType) {
      data = data.filter(p => p.policyType === policyType);
    }
    if (policyholderId) {
      data = data.filter(p => p.policyholderIds.includes(policyholderId));
    }

    return NextResponse.json({ data, total: data.length });
  } catch (error) {
    console.error('GET /api/policies failed:', error);
    return NextResponse.json({ error: 'Failed to fetch policies' }, { status: 500 });
  }
}

/**
 * POST /api/policies
 * `policyNumber` is optional — when absent it is generated from the product
 * line (LFP-/PNP-/ANT- + 8 digits from 10001101). When the new policy is
 * created as `Active` a POLICY_ISSUED event is recorded and published; a
 * `Pending` policy emits nothing until the `issue` lifecycle action runs.
 * Returns { data: policy, event? }.
 */
export async function POST(request: NextRequest) {
  try {
    const body = await request.json() as Partial<Omit<Policy, 'id'>>;

    if (!body.policyType || !body.status) {
      return NextResponse.json(
        { error: 'Missing required fields: policyType, status' },
        { status: 400 }
      );
    }

    if (body.policyNumber && getPolicies().some(p => p.policyNumber === body.policyNumber)) {
      return NextResponse.json(
        { error: `Policy number ${body.policyNumber} already exists` },
        { status: 409 }
      );
    }

    const today = new Date().toISOString().slice(0, 10);
    const issueDate = body.issueDate || today;
    const agent = body.writingAgentId ? getWritingAgent(body.writingAgentId) : undefined;

    const policyInput: Omit<Policy, 'id'> = {
      ...body,
      policyNumber: body.policyNumber || generatePolicyNumber(body.productLine, body.policyType),
      policyType: body.policyType,
      status: body.status,
      issueDate,
      effectiveDate: body.effectiveDate || issueDate,
      statusDate: body.statusDate || issueDate,
      premiumAmount: body.premiumAmount ?? 0,
      premiumFrequency: body.premiumFrequency || 'Monthly',
      faceAmount: body.faceAmount ?? 0,
      policyholderIds: body.policyholderIds || [],
      beneficiaryIds: body.beneficiaryIds || [],
      agentSplit: body.agentSplit ?? 1,
      paymentMonths: body.paymentMonths ?? 0,
      // Fill the agent name from the registry when only the id was supplied.
      writingAgentName: body.writingAgentName || agent?.name,
    };

    const created = createPolicy(policyInput);

    let event: PolicyEvent | undefined;
    if (created.status === 'Active') {
      // Issued today → stamp the real moment; backdated → midnight UTC of the issue date.
      const issued = new Date(`${created.issueDate}T00:00:00.000Z`);
      const occurredAt = created.issueDate === today || Number.isNaN(issued.getTime())
        ? new Date().toISOString()
        : issued.toISOString();
      event = await emitPolicyEvent(created, 'POLICY_ISSUED', occurredAt);
    }

    return NextResponse.json({ data: created, event }, { status: 201 });
  } catch (error) {
    console.error('POST /api/policies failed:', error);
    return NextResponse.json({ error: 'Failed to create policy' }, { status: 500 });
  }
}
