import { NextResponse } from 'next/server';
import { reloadFromPersistence } from '@/lib/services/mockDataService';
import { 
  policiesPersistence, 
  policyHoldersPersistence, 
  beneficiariesPersistence,
  benefitsPersistence,
  policyLoansPersistence,
  auditEntriesPersistence,
  policyEventsPersistence
} from '@/lib/services/persistence';

export async function POST() {
  try {
    policiesPersistence.resetAllRecords();
    policyHoldersPersistence.resetAllRecords();
    beneficiariesPersistence.resetAllRecords();
    benefitsPersistence.resetAllRecords();
    policyLoansPersistence.resetAllRecords();
    auditEntriesPersistence.resetAllRecords();
    policyEventsPersistence.resetAllRecords();
    reloadFromPersistence();

    return NextResponse.json({
      success: true,
      message: 'All records reset to original state. Refresh the page to see changes.',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Reset failed:', error);
    return NextResponse.json(
      { error: 'Reset failed' },
      { status: 500 }
    );
  }
}
