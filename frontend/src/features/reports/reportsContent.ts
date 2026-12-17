import type { Locale } from '../../lib/i18n';
import type { ReportColumnOption, ReportSort } from '../../lib/api';

export type ReportCategoryKey =
  | 'all'
  | 'applications'
  | 'beneficiaries'
  | 'schools'
  | 'donations'
  | 'sponsorships'
  | 'funding'
  | 'payments'
  | 'impact'
  | 'operations';

export interface ReportCategory {
  key: ReportCategoryKey;
  label: string;
  available: number;
  description: string;
}

export interface QuickReport {
  key: string;
  templateKey: string;
  title: string;
  description: string;
  category: ReportCategoryKey;
  categoryLabel: string;
  permission: string;
  severity: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
}

export interface ReportTemplate {
  key: string;
  name: string;
  category: ReportCategoryKey;
  categoryLabel: string;
  format: string;
  formats: string[];
  filters: string[];
  columns: ReportColumnOption[];
  defaultSort: ReportSort;
  lastGenerated: string | null;
  latestSnapshot: { uuid: string; version: number; generated_at: string | null } | null;
}

export interface OperationalInsight {
  key: string;
  label: string;
  value: string;
  tone: 'neutral' | 'info' | 'success' | 'warning' | 'danger';
  path: string;
  permission: string;
}

export interface ScheduledReport {
  title: string;
  cadence: string;
  recipient: string;
  nextRun: string;
}

export interface ReportsCopy {
  title: string;
  description: string;
  generateReport: string;
  savedReports: string;
  scheduleReport: string;
  accessDeniedTitle: string;
  accessDeniedBody: string;
  loading: string;
  loadFailed: string;
  retry: string;
  sections: {
    summary: string;
    summaryDescription: string;
    quick: string;
    quickDescription: string;
    insights: string;
    insightsDescription: string;
    library: string;
    libraryDescription: string;
    builder: string;
    builderDescription: string;
    saved: string;
    savedDescription: string;
    scheduled: string;
    scheduledDescription: string;
    queue: string;
    queueDescription: string;
  };
  filters: {
    search: string;
    searchPlaceholder: string;
    category: string;
    all: string;
  };
  table: {
    report: string;
    category: string;
    lastGenerated: string;
    never: string;
    format: string;
    actions: string;
    empty: string;
  };
  actions: {
    generate: string;
    view: string;
    open: string;
    regenerate: string;
    download: string;
    previewPdf: string;
    buildReport: string;
    clear: string;
    openQueue: string;
    closeQueue: string;
  };
  /** Export formats by the extension the API serves. */
  exports: { pdf: string; xlsx: string; csv: string };
  builder: {
    dataset: string;
    columns: string;
    allColumns: string;
    noColumns: string;
    sort: string;
    output: string;
    outputHint: string;
    region: string;
    school: string;
    academicYear: string;
    supportStatus: string;
    fundingStatus: string;
    noFilters: string;
    ascending: string;
    descending: string;
    noOptions: string;
  };
  queue: {
    queued: string;
    completed: string;
    failed: string;
    existingVersion: string;
    newVersion: string;
    version: string;
  };
  viewer: {
    title: string;
    preparing: string;
    preparingBody: string;
    failed: string;
    retry: string;
    loading: string;
    latest: string;
    older: string;
    newerAvailable: string;
    openLatest: string;
    version: string;
    generatedAt: string;
    generatedBy: string;
    rows: string;
    filters: string;
    allRecords: string;
    sortedBy: string;
    summary: string;
    preview: string;
    showing: string;
    noRows: string;
    history: string;
    viewing: string;
    reused: string;
    regenerateHint: string;
    exportFailed: string;
    close: string;
  };
  scheduledEmpty: string;
  notice: {
    title: string;
    close: string;
    countdown: string;
    paused: string;
  };
}

export const reportsContent: Record<Locale, ReportsCopy> = {
  en: {
    title: 'Reports',
    description: 'Generate operational, financial and impact reports from across the foundation.',
    generateReport: 'Generate Report',
    savedReports: 'Saved Reports',
    scheduleReport: 'Schedule Report',
    accessDeniedTitle: 'Reports access required',
    accessDeniedBody: 'Your account does not currently have permission to view reports.',
    loading: 'Loading reports…',
    loadFailed: 'Reports could not be loaded.',
    retry: 'Try again',
    sections: {
      summary: 'Executive Summary',
      summaryDescription: 'Available reports by operational area.',
      quick: 'Quick Reports',
      quickDescription: 'Common reports staff generate during daily work.',
      insights: 'Operational Insights',
      insightsDescription: 'Live work signals that should guide the next action.',
      library: 'Report Library',
      libraryDescription:
        'Open the latest version of a report, or regenerate it from current data.',
      builder: 'Custom Report Builder',
      builderDescription: 'Choose a report, its filters, columns and sort order.',
      saved: 'Saved Reports',
      savedDescription: 'Every generated version is kept. Open or download any of them.',
      scheduled: 'Scheduled Reports',
      scheduledDescription: 'Recurring reports prepared for the right team at the right time.',
      queue: 'Report Queue',
      queueDescription: 'Your recent report requests and their progress.',
    },
    filters: {
      search: 'Search',
      searchPlaceholder: 'Search reports...',
      category: 'Category',
      all: 'All categories',
    },
    table: {
      report: 'Report',
      category: 'Category',
      lastGenerated: 'Last generated',
      never: 'Not generated yet',
      format: 'Format',
      actions: 'Actions',
      empty: 'No reports match the current filters.',
    },
    actions: {
      generate: 'Generate',
      view: 'View',
      open: 'Open',
      regenerate: 'Regenerate',
      download: 'Download',
      previewPdf: 'Preview PDF',
      buildReport: 'Build Report',
      clear: 'Clear',
      openQueue: 'Report Queue',
      closeQueue: 'Close queue',
    },
    exports: { pdf: 'PDF', xlsx: 'Excel', csv: 'CSV' },
    builder: {
      dataset: 'Report',
      columns: 'Columns',
      allColumns: 'All columns',
      noColumns: 'Choose at least one column.',
      sort: 'Sort by {column}',
      output: 'Preferred format',
      outputHint: 'Any version can be downloaded as PDF, Excel or CSV later.',
      region: 'Region',
      school: 'School',
      academicYear: 'Academic Year',
      supportStatus: 'Support Status',
      fundingStatus: 'Funding Status',
      noFilters: 'This report covers all records and has no filters.',
      ascending: 'Ascending',
      descending: 'Descending',
      noOptions: 'No available options',
    },
    queue: {
      queued: 'Requested',
      completed: 'Ready',
      failed: 'The report could not be generated.',
      existingVersion: 'Saved version',
      newVersion: 'New version',
      version: 'Version {version}',
    },
    viewer: {
      title: 'Report',
      preparing: 'Preparing the report…',
      preparingBody:
        'You can close this window and keep working. The report will be in the report queue when it is ready.',
      failed: 'The report could not be generated.',
      retry: 'Try again',
      loading: 'Loading the report…',
      latest: 'Latest version',
      older: 'Earlier version',
      newerAvailable: 'Version {version} is newer.',
      openLatest: 'Open the latest',
      version: 'Version {version}',
      generatedAt: 'Data as of',
      generatedBy: 'Generated by',
      rows: 'Rows',
      filters: 'Filters',
      allRecords: 'All records',
      sortedBy: 'Sorted by',
      summary: 'Summary',
      preview: 'Preview',
      showing: 'Showing {shown} of {total} rows. Download the report for every row.',
      noRows: 'No records match this report.',
      history: 'Version history',
      viewing: 'Viewing',
      reused:
        'This report had already been generated, so its saved version is shown. Regenerate it for current data.',
      regenerateHint:
        'Regenerating builds a new version from current data. Earlier versions are kept.',
      exportFailed: 'The file could not be prepared.',
      close: 'Close',
    },
    scheduledEmpty: 'No reports are scheduled yet.',
    notice: {
      title: 'Report request',
      close: 'Close response',
      countdown: 'Closing in',
      paused: 'Paused while viewing',
    },
  },
  fr: {
    title: 'Rapports',
    description:
      'Générez des rapports opérationnels, financiers et d’impact pour toute la fondation.',
    generateReport: 'Générer un rapport',
    savedReports: 'Rapports enregistrés',
    scheduleReport: 'Planifier un rapport',
    accessDeniedTitle: 'Accès aux rapports requis',
    accessDeniedBody: 'Votre compte n’a pas encore la permission de consulter les rapports.',
    loading: 'Chargement des rapports…',
    loadFailed: 'Les rapports n’ont pas pu être chargés.',
    retry: 'Réessayer',
    sections: {
      summary: 'Résumé exécutif',
      summaryDescription: 'Rapports disponibles par domaine opérationnel.',
      quick: 'Rapports rapides',
      quickDescription: 'Rapports courants générés pendant le travail quotidien.',
      insights: 'Signaux opérationnels',
      insightsDescription: 'Indicateurs de travail qui orientent la prochaine action.',
      library: 'Bibliothèque de rapports',
      libraryDescription:
        'Ouvrez la dernière version d’un rapport ou régénérez-le à partir des données actuelles.',
      builder: 'Créateur de rapport',
      builderDescription: 'Choisissez un rapport, ses filtres, ses colonnes et son tri.',
      saved: 'Rapports enregistrés',
      savedDescription:
        'Chaque version générée est conservée. Ouvrez ou téléchargez n’importe laquelle.',
      scheduled: 'Rapports planifiés',
      scheduledDescription: 'Rapports récurrents préparés pour la bonne équipe au bon moment.',
      queue: 'File des rapports',
      queueDescription: 'Vos demandes de rapport récentes et leur progression.',
    },
    filters: {
      search: 'Recherche',
      searchPlaceholder: 'Rechercher des rapports...',
      category: 'Catégorie',
      all: 'Toutes les catégories',
    },
    table: {
      report: 'Rapport',
      category: 'Catégorie',
      lastGenerated: 'Dernière génération',
      never: 'Pas encore généré',
      format: 'Format',
      actions: 'Actions',
      empty: 'Aucun rapport ne correspond aux filtres actuels.',
    },
    actions: {
      generate: 'Générer',
      view: 'Voir',
      open: 'Ouvrir',
      regenerate: 'Régénérer',
      download: 'Télécharger',
      previewPdf: 'Aperçu PDF',
      buildReport: 'Créer le rapport',
      clear: 'Effacer',
      openQueue: 'File des rapports',
      closeQueue: 'Fermer la file',
    },
    exports: { pdf: 'PDF', xlsx: 'Excel', csv: 'CSV' },
    builder: {
      dataset: 'Rapport',
      columns: 'Colonnes',
      allColumns: 'Toutes les colonnes',
      noColumns: 'Choisissez au moins une colonne.',
      sort: 'Trier par {column}',
      output: 'Format préféré',
      outputHint: 'Chaque version peut ensuite être téléchargée en PDF, Excel ou CSV.',
      region: 'Région',
      school: 'École',
      academicYear: 'Année scolaire',
      supportStatus: 'Statut de soutien',
      fundingStatus: 'Statut de financement',
      noFilters: 'Ce rapport couvre tous les enregistrements et n’a pas de filtre.',
      ascending: 'Croissant',
      descending: 'Décroissant',
      noOptions: 'Aucune option disponible',
    },
    queue: {
      queued: 'Demandé',
      completed: 'Prêt',
      failed: 'Le rapport n’a pas pu être généré.',
      existingVersion: 'Version enregistrée',
      newVersion: 'Nouvelle version',
      version: 'Version {version}',
    },
    viewer: {
      title: 'Rapport',
      preparing: 'Préparation du rapport…',
      preparingBody:
        'Vous pouvez fermer cette fenêtre et continuer. Le rapport sera dans la file des rapports dès qu’il sera prêt.',
      failed: 'Le rapport n’a pas pu être généré.',
      retry: 'Réessayer',
      loading: 'Chargement du rapport…',
      latest: 'Dernière version',
      older: 'Version antérieure',
      newerAvailable: 'La version {version} est plus récente.',
      openLatest: 'Ouvrir la dernière',
      version: 'Version {version}',
      generatedAt: 'Données au',
      generatedBy: 'Généré par',
      rows: 'Lignes',
      filters: 'Filtres',
      allRecords: 'Tous les enregistrements',
      sortedBy: 'Trié par',
      summary: 'Résumé',
      preview: 'Aperçu',
      showing:
        'Affichage de {shown} lignes sur {total}. Téléchargez le rapport pour toutes les lignes.',
      noRows: 'Aucun enregistrement ne correspond à ce rapport.',
      history: 'Historique des versions',
      viewing: 'Affichée',
      reused:
        'Ce rapport avait déjà été généré : sa version enregistrée est affichée. Régénérez-le pour les données actuelles.',
      regenerateHint:
        'Régénérer crée une nouvelle version à partir des données actuelles. Les versions précédentes sont conservées.',
      exportFailed: 'Le fichier n’a pas pu être préparé.',
      close: 'Fermer',
    },
    scheduledEmpty: 'Aucun rapport n’est encore planifié.',
    notice: {
      title: 'Demande de rapport',
      close: 'Fermer la réponse',
      countdown: 'Fermeture dans',
      paused: 'En pause pendant la consultation',
    },
  },
};

/** Fills `{name}` placeholders in a copy string. */
export function fillCopy(template: string, values: Record<string, string | number>): string {
  return template.replace(/\{(\w+)\}/g, (match, key: string) =>
    key in values ? String(values[key]) : match,
  );
}

export function formatReportDate(value: string | null | undefined, locale: Locale): string {
  if (!value) {
    return '—';
  }

  const date = new Date(value);

  if (Number.isNaN(date.getTime())) {
    return value;
  }

  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-GB', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
}
