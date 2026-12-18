import type { Locale } from '../../../lib/i18n';

export interface PublicBlogCopy {
  heroEyebrow: string;
  intro: string;
  heroImageAlt: string;
  searchLabel: string;
  searchPlaceholder: string;
  allCategories: string;
  allTags: string;
  featured: string;
  latest: string;
  read: string;
  minRead: string;
  readingTime: string;
  emptyTitle: string;
  emptyBody: string;
  loading: string;
  loadMore: string;
  loadingMore: string;
  /** "{shown}" and "{total}" are replaced. */
  showing: string;
  errorTitle: string;
  errorBody: string;
  retry: string;
  notFoundTitle: string;
  notFoundBody: string;
  backToBlog: string;
  published: string;
  writtenBy: string;
  aboutTitle: string;
  themes: string;
  organization: string;
  videoLabel: string;
}

export const publicBlogContent: Record<Locale, PublicBlogCopy> = {
  en: {
    heroEyebrow: 'Stories from the work',
    intro:
      'Carefully published notes about education, families, schools, and the communities helping children continue learning.',
    heroImageAlt: 'Children and community around education support.',
    searchLabel: 'Search stories',
    searchPlaceholder: 'Search education, school fees, mentorship...',
    allCategories: 'All stories',
    allTags: 'All themes',
    featured: 'Featured note',
    latest: 'Latest notes',
    read: 'Read note',
    minRead: 'min read',
    readingTime: 'Reading time',
    emptyTitle: 'No stories match this view yet.',
    emptyBody: 'Try another category or clear the search to see more field notes.',
    loading: 'Loading stories...',
    loadMore: 'Show more stories',
    loadingMore: 'Loading more...',
    showing: 'Showing {shown} of {total}',
    errorTitle: 'Stories could not be loaded.',
    errorBody: 'Check your connection and try again in a moment.',
    retry: 'Try again',
    notFoundTitle: 'This story could not be found.',
    notFoundBody: 'It may have been moved or unpublished. Browse the latest field notes instead.',
    backToBlog: 'Back to blog',
    published: 'Published',
    writtenBy: 'Written by',
    aboutTitle: 'About this note',
    themes: 'Themes',
    organization: 'TriumphChi Foundation',
    videoLabel: 'Video from the article',
  },
  fr: {
    heroEyebrow: 'Récits du terrain',
    intro:
      'Des notes soigneusement publiées sur l’éducation, les familles, les écoles et les communautés qui aident les enfants à continuer d’apprendre.',
    heroImageAlt: 'Enfants et communauté autour du soutien scolaire.',
    searchLabel: 'Rechercher',
    searchPlaceholder: 'Rechercher éducation, frais scolaires, mentorat...',
    allCategories: 'Tous les récits',
    allTags: 'Tous les thèmes',
    featured: 'Note à la une',
    latest: 'Dernières notes',
    read: 'Lire la note',
    minRead: 'min de lecture',
    readingTime: 'Temps de lecture',
    emptyTitle: 'Aucun récit ne correspond encore à cette vue.',
    emptyBody: 'Essayez une autre catégorie ou effacez la recherche.',
    loading: 'Chargement des récits...',
    loadMore: 'Afficher plus de récits',
    loadingMore: 'Chargement...',
    showing: '{shown} sur {total}',
    errorTitle: 'Les récits n’ont pas pu être chargés.',
    errorBody: 'Vérifiez votre connexion et réessayez dans un instant.',
    retry: 'Réessayer',
    notFoundTitle: 'Ce récit est introuvable.',
    notFoundBody: 'Il a peut-être été déplacé ou retiré. Parcourez plutôt les dernières notes.',
    backToBlog: 'Retour au blog',
    published: 'Publié',
    writtenBy: 'Rédigé par',
    aboutTitle: 'À propos de cette note',
    themes: 'Thèmes',
    organization: 'Fondation TriumphChi',
    videoLabel: 'Vidéo de l’article',
  },
};

export function formatPublicDate(
  value: string | null | undefined,
  locale: Locale,
  month: 'long' | 'short' = 'long',
): string | null {
  if (!value) {
    return null;
  }

  return new Intl.DateTimeFormat(locale === 'fr' ? 'fr-FR' : 'en-US', {
    day: 'numeric',
    month,
    year: 'numeric',
  }).format(new Date(value));
}
