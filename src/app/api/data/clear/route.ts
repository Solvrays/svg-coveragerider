import { NextResponse } from 'next/server';
import { clearAllData } from '@/lib/services/persistence';
import { reloadFromPersistence } from '@/lib/services/mockDataService';

export async function DELETE() {
  try {
    clearAllData();
    reloadFromPersistence();
    
    return NextResponse.json({
      success: true,
      message: 'All data cleared. Refresh the page to regenerate fresh mock data.',
      timestamp: new Date().toISOString(),
    });
  } catch (error) {
    console.error('Clear failed:', error);
    return NextResponse.json(
      { error: 'Clear failed' },
      { status: 500 }
    );
  }
}
