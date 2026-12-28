// Pure widget snapshot builder with Discreet Mode strictly enabled by default.
// Zero meeting names, venue titles, or recovery wording leak when discreetMode is true.

export interface WidgetPrefs {
  discreetMode: boolean;
  showDayCounter: boolean;
}

export const DEFAULT_WIDGET_PREFS: WidgetPrefs = {
  discreetMode: true,
  showDayCounter: false,
};

export interface WidgetPlanInput {
  title: string;
  when: string;
  time?: string;
  place?: string;
}

export interface WidgetSnapshot {
  planHeader: string;
  planTitle: string;
  planDetail: string;
  counterHeader: string;
  counterTitle: string;
  counterDetail: string;
  discreetMode: boolean;
}

export function buildWidgetSnapshot(params: {
  nextPlan?: WidgetPlanInput | null;
  discreetMode?: boolean;
  showDayCounter?: boolean;
  daysSober?: number | null;
}): WidgetSnapshot {
  const discreetMode = params.discreetMode !== false;
  const showDayCounter = Boolean(params.showDayCounter);
  const nextPlan = params.nextPlan || null;

  if (discreetMode) {
    const hour = Number((nextPlan?.time || '18:00').split(':')[0]);
    const genericTitle = nextPlan
      ? Number.isFinite(hour) && hour < 17
        ? 'Personal plan'
        : 'Evening plan'
      : 'No plan today';
    const genericDetail = nextPlan ? nextPlan.when : 'Open app to browse';
    return {
      planHeader: 'Next Plan',
      planTitle: genericTitle,
      planDetail: genericDetail,
      counterHeader: 'Private Counter',
      counterTitle: 'Hidden',
      counterDetail: 'Tap to unlock',
      discreetMode: true,
    };
  }

  return {
    planHeader: 'Next Plan',
    planTitle: nextPlan ? nextPlan.title : 'No plan saved',
    planDetail: nextPlan
      ? [nextPlan.place, nextPlan.when].filter(Boolean).join(', ')
      : 'Save a plan in My Week',
    counterHeader: 'Private Counter',
    counterTitle:
      showDayCounter && typeof params.daysSober === 'number' && params.daysSober >= 0
        ? `${params.daysSober} days`
        : 'Opt-in only',
    counterDetail:
      showDayCounter && typeof params.daysSober === 'number' && params.daysSober >= 0
        ? 'Visible on this device'
        : 'Off by default',
    discreetMode: false,
  };
}
