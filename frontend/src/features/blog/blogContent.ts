import type { Locale } from '../../lib/i18n';

export interface BlogCopy {
  title: string;
  description: string;
  create: string;
  refresh: string;
  save: string;
  saving: string;
  cancel: string;
  edit: string;
  publish: string;
  archive: string;
  sendToReview: string;
  accessDeniedTitle: string;
  accessDeniedBody: string;
  tabs: {
    posts: string;
    moderation: string;
    categories: string;
    tags: string;
  };
  summary: {
    total: string;
    draft: string;
    review: string;
    published: string;
    scheduled: string;
    archived: string;
  };
  filters: {
    search: string;
    searchPlaceholder: string;
    status: string;
    allStatuses: string;
    featured: string;
    reset: string;
  };
  table: {
    title: string;
    description: string;
    story: string;
    status: string;
    category: string;
    author: string;
    published: string;
    actions: string;
    open: string;
    empty: string;
    loading: string;
    previous: string;
    next: string;
  };
  detail: {
    title: string;
    emptyTitle: string;
    emptyBody: string;
    loading: string;
    close: string;
    preview: string;
    metadata: string;
    tags: string;
    noTags: string;
    featured: string;
    readingTime: string;
    /** "{minutes}" is replaced. */
    minutes: string;
    publicPage: string;
    /** "{date}" is replaced. */
    scheduledFor: string;
    earlierLinks: string;
    earlierLinksHint: string;
    delete: string;
    deleteTitle: string;
    deleteBody: string;
    deleteConfirm: string;
    deleting: string;
  };
  moderation: {
    loading: string;
    emptyTitle: string;
    emptyBody: string;
    needsReview: string;
    noExcerpt: string;
    author: string;
    category: string;
    tags: string;
    unknownAuthor: string;
    review: string;
    approve: string;
    reject: string;
  };
  taxonomy: {
    category: string;
    tag: string;
    categories: string;
    tags: string;
    createCategory: string;
    createTag: string;
    editCategory: string;
    editTag: string;
    details: string;
    name: string;
    slug: string;
    englishSlug: string;
    frenchSlug: string;
    actions: string;
    save: string;
    emptyCategories: string;
    emptyTags: string;
    noSelectionTitle: string;
    noSelectionBody: string;
    deleteCategoryConfirm: string;
    deleteTagConfirm: string;
  };
  form: {
    titleCreate: string;
    titleEdit: string;
    description: string;
    english: string;
    french: string;
    title: string;
    slug: string;
    excerpt: string;
    body: string;
    category: string;
    tags: string;
    status: string;
    featured: string;
    imagePath: string;
    imageAlt: string;
    media: string;
    uploadMedia: string;
    uploadingMedia: string;
    mediaHelp: string;
    removeMedia: string;
    removeMediaPlaced: string;
    mediaTitle: string;
    mediaAlt: string;
    mediaCaption: string;
    mediaCredit: string;
    mediaLayout: string;
    layouts: { full: string; inset: string; side: string };
    insertMedia: string;
    placedInText: string;
    notPlaced: string;
    seoTitle: string;
    seoDescription: string;
    /** "{count}" and "{max}" are replaced. */
    characters: string;
    write: string;
    preview: string;
    previewEmpty: string;
    /** "{minutes}" is replaced. */
    readingEstimate: string;
    toolbar: {
      label: string;
      heading: string;
      subheading: string;
      bold: string;
      italic: string;
      link: string;
      bulletList: string;
      numberedList: string;
      quote: string;
      insertMedia: string;
    };
    linkTextPlaceholder: string;
    markdownHelp: string;
    insertMediaEmpty: string;
    linkPreview: string;
    linkDraftHint: string;
    linkLockedHint: string;
    changeLink: string;
    changeLinkTitle: string;
    changeLinkWarning: string;
    changeLinkConfirm: string;
    keepLink: string;
    linkNoPermission: string;
    publishDate: string;
    publishDateHint: string;
    scheduledHint: string;
    unsavedChanges: string;
    discardChanges: string;
    uploadBlocked: string;
    featuredBlocked: string;
    uploadFailed: string;
  };
  errors: {
    save: string;
    status: string;
    delete: string;
    saveTaxonomy: string;
    deleteTaxonomy: string;
  };
  statuses: Record<string, string>;
}

export const blogContent: Record<Locale, BlogCopy> = {
  en: {
    title: 'Blog',
    description:
      'Publish field notes, education insights, and foundation updates for the public site.',
    create: 'New Post',
    refresh: 'Refresh',
    save: 'Save Post',
    saving: 'Saving...',
    cancel: 'Cancel',
    edit: 'Edit',
    publish: 'Publish',
    archive: 'Archive',
    sendToReview: 'Send to Review',
    accessDeniedTitle: 'Access unavailable',
    accessDeniedBody: 'Your account does not have permission to manage blog content.',
    tabs: {
      posts: 'Posts',
      moderation: 'Moderation queue',
      categories: 'Categories',
      tags: 'Tags',
    },
    summary: {
      total: 'Total Posts',
      draft: 'Drafts',
      review: 'In Review',
      published: 'Published',
      scheduled: 'Scheduled',
      archived: 'Archived',
    },
    filters: {
      search: 'Search posts',
      searchPlaceholder: 'Title, reference, excerpt...',
      status: 'Status',
      allStatuses: 'All statuses',
      featured: 'Featured only',
      reset: 'Reset',
    },
    table: {
      title: 'Editorial Desk',
      description: 'Review article status, public readiness, and publishing actions.',
      story: 'Story',
      status: 'Status',
      category: 'Category',
      author: 'Author',
      published: 'Published',
      actions: 'Actions',
      open: 'Open',
      empty: 'No posts match these filters.',
      loading: 'Loading posts...',
      previous: 'Previous',
      next: 'Next',
    },
    detail: {
      title: 'Post details',
      emptyTitle: 'Select a post',
      emptyBody: 'Open a post to preview the article, metadata, and publishing state.',
      loading: 'Loading post...',
      close: 'Close',
      preview: 'Reader preview',
      metadata: 'Publication details',
      tags: 'Themes',
      noTags: 'No themes attached',
      featured: 'Featured',
      readingTime: 'Reading time',
      minutes: '{minutes} min',
      publicPage: 'Public page',
      scheduledFor: 'Scheduled for {date}',
      earlierLinks: 'Earlier links',
      earlierLinksHint: 'These links still open this article.',
      delete: 'Delete',
      deleteTitle: 'Delete this post?',
      deleteBody:
        'The post leaves the public site and this list. Its links stop working. Uploaded files are kept.',
      deleteConfirm: 'Delete post',
      deleting: 'Deleting...',
    },
    moderation: {
      loading: 'Loading the moderation queue...',
      emptyTitle: 'All caught up',
      emptyBody: 'No posts are waiting for review.',
      needsReview: 'Needs review',
      noExcerpt: 'No excerpt provided.',
      author: 'Author',
      category: 'Category',
      tags: 'Themes',
      unknownAuthor: 'Unknown',
      review: 'Review content',
      approve: 'Approve and publish',
      reject: 'Return to draft',
    },
    taxonomy: {
      category: 'Category',
      tag: 'Tag',
      categories: 'Categories',
      tags: 'Tags',
      createCategory: 'Create category',
      createTag: 'Create tag',
      editCategory: 'Edit category',
      editTag: 'Edit tag',
      details: 'Details',
      name: 'Name',
      slug: 'Link',
      englishSlug: 'English link',
      frenchSlug: 'French link',
      actions: 'Actions',
      save: 'Save',
      emptyCategories: 'No categories yet.',
      emptyTags: 'No tags yet.',
      noSelectionTitle: 'No item selected',
      noSelectionBody:
        'Select a category or tag to see its details. Create and edit open in a dialog.',
      deleteCategoryConfirm: 'Delete this category? Posts keep their text but lose this category.',
      deleteTagConfirm: 'Delete this tag? Posts keep their text but lose this tag.',
    },
    form: {
      titleCreate: 'Create Post',
      titleEdit: 'Edit Post',
      description: 'Write in English first; French is optional and falls back to English.',
      english: 'English',
      french: 'French',
      title: 'Title',
      slug: 'Link',
      excerpt: 'Excerpt',
      body: 'Article text',
      category: 'Category',
      tags: 'Themes',
      status: 'Status',
      featured: 'Feature on blog page',
      imagePath: 'Featured image',
      imageAlt: 'Image description',
      media: 'Images and videos',
      uploadMedia: 'Upload files',
      uploadingMedia: 'Uploading...',
      mediaHelp:
        'Upload safe images or videos (up to 50 MB each), then insert them where they belong in the text. Files stay here until you remove them.',
      removeMedia: 'Remove',
      removeMediaPlaced:
        'This file is placed in the text. Remove it from the post and from the text?',
      mediaTitle: 'Title',
      mediaAlt: 'Alt text',
      mediaCaption: 'Caption',
      mediaCredit: 'Credit',
      mediaLayout: 'Layout',
      layouts: { full: 'Full width', inset: 'Centred', side: 'Beside the text' },
      insertMedia: 'Insert in text',
      placedInText: 'In the text',
      notPlaced: 'Not in the text yet',
      seoTitle: 'SEO title',
      seoDescription: 'SEO description',
      characters: '{count}/{max}',
      write: 'Write',
      preview: 'Preview',
      previewEmpty: 'Nothing to preview yet.',
      readingEstimate: 'About {minutes} min read',
      toolbar: {
        label: 'Formatting',
        heading: 'Heading',
        subheading: 'Subheading',
        bold: 'Bold',
        italic: 'Italic',
        link: 'Link',
        bulletList: 'Bulleted list',
        numberedList: 'Numbered list',
        quote: 'Quote',
        insertMedia: 'Insert image or video',
      },
      linkTextPlaceholder: 'link text',
      markdownHelp:
        'Markdown: ## heading, **bold**, *italic*, [text](https://…), - list, > quote. Leave an empty line between paragraphs.',
      insertMediaEmpty: 'Upload an image or video below, then insert it here.',
      linkPreview: 'Public link',
      linkDraftHint:
        'Follows the title until you edit it. It becomes fixed once the post is published.',
      linkLockedHint: 'This link has been public. Changing it is a separate, confirmed step.',
      changeLink: 'Change link',
      changeLinkTitle: 'Change the public link',
      changeLinkWarning:
        'People and search engines already use the current link. After the change, the old link redirects to the new one, and no other post can take it.',
      changeLinkConfirm: 'I understand and want to change this link.',
      keepLink: 'Keep the current link',
      linkNoPermission: 'You do not have permission to change the link of a published post.',
      publishDate: 'Publish date',
      publishDateHint: 'Readers see the post from this date and time.',
      scheduledHint: 'Scheduled: the post stays hidden until this date.',
      unsavedChanges: 'You have unsaved changes. Leave without saving?',
      discardChanges: 'Discard changes',
      uploadBlocked: '{file} cannot be uploaded to the blog.',
      featuredBlocked: '{file} cannot be used as a featured image.',
      uploadFailed: 'The upload did not finish. Please try again.',
    },
    errors: {
      save: 'The post could not be saved.',
      status: 'The post status could not be changed.',
      delete: 'The post could not be deleted.',
      saveTaxonomy: 'This item could not be saved.',
      deleteTaxonomy: 'This item could not be deleted.',
    },
    statuses: {
      draft: 'Draft',
      review: 'In Review',
      published: 'Published',
      archived: 'Archived',
    },
  },
  fr: {
    title: 'Blog',
    description:
      'Publiez les notes de terrain, les analyses éducatives et les nouvelles de la fondation.',
    create: 'Nouvel article',
    refresh: 'Actualiser',
    save: 'Enregistrer',
    saving: 'Enregistrement...',
    cancel: 'Annuler',
    edit: 'Modifier',
    publish: 'Publier',
    archive: 'Archiver',
    sendToReview: 'Envoyer en revue',
    accessDeniedTitle: 'Accès indisponible',
    accessDeniedBody: 'Votre compte n’a pas la permission de gérer le blog.',
    tabs: {
      posts: 'Articles',
      moderation: 'File de modération',
      categories: 'Catégories',
      tags: 'Étiquettes',
    },
    summary: {
      total: 'Articles',
      draft: 'Brouillons',
      review: 'En revue',
      published: 'Publiés',
      scheduled: 'Programmés',
      archived: 'Archivés',
    },
    filters: {
      search: 'Rechercher',
      searchPlaceholder: 'Titre, référence, extrait...',
      status: 'Statut',
      allStatuses: 'Tous les statuts',
      featured: 'À la une seulement',
      reset: 'Réinitialiser',
    },
    table: {
      title: 'Bureau éditorial',
      description: 'Suivez les statuts, la préparation publique et les actions de publication.',
      story: 'Article',
      status: 'Statut',
      category: 'Catégorie',
      author: 'Auteur',
      published: 'Publié',
      actions: 'Actions',
      open: 'Ouvrir',
      empty: 'Aucun article ne correspond à ces filtres.',
      loading: 'Chargement...',
      previous: 'Précédent',
      next: 'Suivant',
    },
    detail: {
      title: 'Détails',
      emptyTitle: 'Sélectionnez un article',
      emptyBody: 'Ouvrez un article pour vérifier le contenu, les métadonnées et le statut.',
      loading: 'Chargement...',
      close: 'Fermer',
      preview: 'Aperçu lecteur',
      metadata: 'Publication',
      tags: 'Thèmes',
      noTags: 'Aucun thème',
      featured: 'À la une',
      readingTime: 'Temps de lecture',
      minutes: '{minutes} min',
      publicPage: 'Page publique',
      scheduledFor: 'Programmé pour le {date}',
      earlierLinks: 'Anciens liens',
      earlierLinksHint: 'Ces liens ouvrent toujours cet article.',
      delete: 'Supprimer',
      deleteTitle: 'Supprimer cet article ?',
      deleteBody:
        'L’article quitte le site public et cette liste. Ses liens ne fonctionnent plus. Les fichiers téléversés sont conservés.',
      deleteConfirm: 'Supprimer l’article',
      deleting: 'Suppression...',
    },
    moderation: {
      loading: 'Chargement de la file de modération...',
      emptyTitle: 'Tout est à jour',
      emptyBody: 'Aucun article n’attend de revue.',
      needsReview: 'À relire',
      noExcerpt: 'Aucun extrait.',
      author: 'Auteur',
      category: 'Catégorie',
      tags: 'Thèmes',
      unknownAuthor: 'Inconnu',
      review: 'Relire le contenu',
      approve: 'Approuver et publier',
      reject: 'Renvoyer en brouillon',
    },
    taxonomy: {
      category: 'Catégorie',
      tag: 'Étiquette',
      categories: 'Catégories',
      tags: 'Étiquettes',
      createCategory: 'Créer une catégorie',
      createTag: 'Créer une étiquette',
      editCategory: 'Modifier la catégorie',
      editTag: 'Modifier l’étiquette',
      details: 'Détails',
      name: 'Nom',
      slug: 'Lien',
      englishSlug: 'Lien anglais',
      frenchSlug: 'Lien français',
      actions: 'Actions',
      save: 'Enregistrer',
      emptyCategories: 'Aucune catégorie pour l’instant.',
      emptyTags: 'Aucune étiquette pour l’instant.',
      noSelectionTitle: 'Aucun élément sélectionné',
      noSelectionBody:
        'Sélectionnez une catégorie ou une étiquette pour voir ses détails. La création et la modification s’ouvrent dans une fenêtre.',
      deleteCategoryConfirm:
        'Supprimer cette catégorie ? Les articles gardent leur texte mais perdent cette catégorie.',
      deleteTagConfirm:
        'Supprimer cette étiquette ? Les articles gardent leur texte mais perdent cette étiquette.',
    },
    form: {
      titleCreate: 'Créer un article',
      titleEdit: 'Modifier l’article',
      description: 'Rédigez d’abord en anglais ; le français est facultatif et reprend l’anglais.',
      english: 'Anglais',
      french: 'Français',
      title: 'Titre',
      slug: 'Lien',
      excerpt: 'Extrait',
      body: 'Texte de l’article',
      category: 'Catégorie',
      tags: 'Thèmes',
      status: 'Statut',
      featured: 'Mettre à la une',
      imagePath: 'Image principale',
      imageAlt: 'Description de l’image',
      media: 'Images et vidéos',
      uploadMedia: 'Téléverser des fichiers',
      uploadingMedia: 'Téléversement...',
      mediaHelp:
        'Téléversez des images ou vidéos sûres (50 Mo maximum chacune), puis insérez-les au bon endroit du texte. Les fichiers restent ici jusqu’à ce que vous les retiriez.',
      removeMedia: 'Retirer',
      removeMediaPlaced:
        'Ce fichier est placé dans le texte. Le retirer de l’article et du texte ?',
      mediaTitle: 'Titre',
      mediaAlt: 'Texte alternatif',
      mediaCaption: 'Légende',
      mediaCredit: 'Crédit',
      mediaLayout: 'Mise en page',
      layouts: { full: 'Pleine largeur', inset: 'Centré', side: 'À côté du texte' },
      insertMedia: 'Insérer dans le texte',
      placedInText: 'Dans le texte',
      notPlaced: 'Pas encore dans le texte',
      seoTitle: 'Titre SEO',
      seoDescription: 'Description SEO',
      characters: '{count}/{max}',
      write: 'Rédiger',
      preview: 'Aperçu',
      previewEmpty: 'Rien à prévisualiser pour l’instant.',
      readingEstimate: 'Environ {minutes} min de lecture',
      toolbar: {
        label: 'Mise en forme',
        heading: 'Titre',
        subheading: 'Sous-titre',
        bold: 'Gras',
        italic: 'Italique',
        link: 'Lien',
        bulletList: 'Liste à puces',
        numberedList: 'Liste numérotée',
        quote: 'Citation',
        insertMedia: 'Insérer une image ou une vidéo',
      },
      linkTextPlaceholder: 'texte du lien',
      markdownHelp:
        'Markdown : ## titre, **gras**, *italique*, [texte](https://…), - liste, > citation. Laissez une ligne vide entre les paragraphes.',
      insertMediaEmpty: 'Téléversez une image ou une vidéo ci-dessous, puis insérez-la ici.',
      linkPreview: 'Lien public',
      linkDraftHint:
        'Suit le titre tant que vous ne le modifiez pas. Il devient fixe une fois l’article publié.',
      linkLockedHint: 'Ce lien a été public. Le modifier est une étape séparée et confirmée.',
      changeLink: 'Modifier le lien',
      changeLinkTitle: 'Modifier le lien public',
      changeLinkWarning:
        'Des personnes et des moteurs de recherche utilisent déjà le lien actuel. Après le changement, l’ancien lien redirige vers le nouveau et aucun autre article ne peut le reprendre.',
      changeLinkConfirm: 'Je comprends et je veux modifier ce lien.',
      keepLink: 'Garder le lien actuel',
      linkNoPermission: 'Vous n’avez pas la permission de modifier le lien d’un article publié.',
      publishDate: 'Date de publication',
      publishDateHint: 'Les lecteurs voient l’article à partir de cette date et heure.',
      scheduledHint: 'Programmé : l’article reste masqué jusqu’à cette date.',
      unsavedChanges: 'Vous avez des modifications non enregistrées. Quitter sans enregistrer ?',
      discardChanges: 'Abandonner les modifications',
      uploadBlocked: '{file} ne peut pas être téléversé sur le blog.',
      featuredBlocked: '{file} ne peut pas servir d’image principale.',
      uploadFailed: 'Le téléversement n’a pas abouti. Veuillez réessayer.',
    },
    errors: {
      save: 'L’article n’a pas pu être enregistré.',
      status: 'Le statut de l’article n’a pas pu être modifié.',
      delete: 'L’article n’a pas pu être supprimé.',
      saveTaxonomy: 'Cet élément n’a pas pu être enregistré.',
      deleteTaxonomy: 'Cet élément n’a pas pu être supprimé.',
    },
    statuses: {
      draft: 'Brouillon',
      review: 'En revue',
      published: 'Publié',
      archived: 'Archivé',
    },
  },
};

export function fillBlogCopy(template: string, values: Record<string, string | number>): string {
  return Object.entries(values).reduce(
    (text, [key, value]) => text.split(`{${key}}`).join(String(value)),
    template,
  );
}
