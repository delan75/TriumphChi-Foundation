import { useState } from 'react';
import { AlertTriangle, CheckCircle2, KeyRound, Loader2 } from 'lucide-react';
import { ApiRequestError, apiChangePassword, type AuthUser } from '../../lib/api';
import { queryClient } from '../../lib/queryClient';
import type { Locale } from '../../lib/i18n';
import { PasswordField } from '../ui/PasswordField';
import { cn } from '../ui/cn';

interface ChangePasswordFormProps {
  locale: Locale;
  mode?: 'self-service' | 'forced';
  onSuccess?: (user: AuthUser) => void;
}

const copy = {
  en: {
    currentPasswordLabel: 'Current password',
    newPasswordLabel: 'New password',
    confirmPasswordLabel: 'Confirm new password',
    passwordHelp: 'Must be at least 8 characters and different from your current password.',
    submitSelf: 'Update Password',
    submitForced: 'Set New Password & Continue',
    saving: 'Updating password...',
    currentRequired: 'Please enter your current password.',
    newRequired: 'Please enter a new password.',
    newMinLength: 'New password must be at least 8 characters.',
    mustDiffer: 'New password must be different from your current password.',
    confirmRequired: 'Please confirm your new password.',
    mismatch: 'Password confirmation does not match.',
    successFallback: 'Your password has been updated successfully.',
    errorFallback: 'Failed to update password. Please verify your entries and try again.',
  },
  fr: {
    currentPasswordLabel: 'Mot de passe actuel',
    newPasswordLabel: 'Nouveau mot de passe',
    confirmPasswordLabel: 'Confirmer le nouveau mot de passe',
    passwordHelp:
      'Doit contenir au moins 8 caractères et être différent de votre mot de passe actuel.',
    submitSelf: 'Mettre à jour le mot de passe',
    submitForced: 'Définir le nouveau mot de passe et continuer',
    saving: 'Mise à jour en cours...',
    currentRequired: 'Veuillez saisir votre mot de passe actuel.',
    newRequired: 'Veuillez saisir un nouveau mot de passe.',
    newMinLength: 'Le nouveau mot de passe doit contenir au moins 8 caractères.',
    mustDiffer: 'Le nouveau mot de passe doit être différent du mot de passe actuel.',
    confirmRequired: 'Veuillez confirmer votre nouveau mot de passe.',
    mismatch: 'La confirmation du mot de passe ne correspond pas.',
    successFallback: 'Votre mot de passe a été mis à jour avec succès.',
    errorFallback:
      'Impossible de mettre à jour le mot de passe. Veuillez vérifier vos informations.',
  },
} as const;

export function ChangePasswordForm({
  locale,
  mode = 'self-service',
  onSuccess,
}: ChangePasswordFormProps) {
  const t = copy[locale];
  const [formData, setFormData] = useState({
    current_password: '',
    password: '',
    password_confirmation: '',
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const handleChange = (event: React.ChangeEvent<HTMLInputElement>) => {
    const { name, value } = event.target;
    setFormData((current) => ({ ...current, [name]: value }));
    if (errors[name]) {
      setErrors((current) => ({ ...current, [name]: '' }));
    }
    if (submitError) {
      setSubmitError(null);
    }
    if (successMessage) {
      setSuccessMessage(null);
    }
  };

  const validate = (): Record<string, string> => {
    const nextErrors: Record<string, string> = {};

    if (!formData.current_password) {
      nextErrors.current_password = t.currentRequired;
    }

    if (!formData.password) {
      nextErrors.password = t.newRequired;
    } else if (formData.password.length < 8) {
      nextErrors.password = t.newMinLength;
    } else if (formData.current_password && formData.password === formData.current_password) {
      nextErrors.password = t.mustDiffer;
    }

    if (!formData.password_confirmation) {
      nextErrors.password_confirmation = t.confirmRequired;
    } else if (formData.password !== formData.password_confirmation) {
      nextErrors.password_confirmation = t.mismatch;
    }

    return nextErrors;
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    setSubmitError(null);
    setSuccessMessage(null);

    const validationErrors = validate();
    setErrors(validationErrors);
    if (Object.keys(validationErrors).length > 0) {
      return;
    }

    setIsSubmitting(true);
    try {
      const response = await apiChangePassword(formData);
      setFormData({
        current_password: '',
        password: '',
        password_confirmation: '',
      });
      setErrors({});
      setSuccessMessage(response.message || t.successFallback);
      void queryClient.invalidateQueries({ queryKey: ['auth-me-profile'] });
      void queryClient.invalidateQueries({ queryKey: ['dashboard-summary'] });
      onSuccess?.(response.user);
    } catch (error) {
      if (error instanceof ApiRequestError && error.errors) {
        const fieldErrors: Record<string, string> = {};
        for (const [key, messages] of Object.entries(error.errors)) {
          if (Array.isArray(messages) && typeof messages[0] === 'string') {
            fieldErrors[key] = messages[0];
          }
        }
        if (Object.keys(fieldErrors).length > 0) {
          setErrors(fieldErrors);
        }
      }
      setSubmitError(error instanceof Error ? error.message : t.errorFallback);
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <form onSubmit={handleSubmit} className="space-y-4" noValidate>
      {successMessage && (
        <div
          role="status"
          className="flex items-start gap-2.5 rounded-md border border-emerald-200 bg-emerald-50 p-3 text-sm font-medium text-emerald-900"
        >
          <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-700" aria-hidden="true" />
          <span>{successMessage}</span>
        </div>
      )}

      {submitError && (
        <div
          role="alert"
          className="flex items-start gap-2.5 rounded-md border border-red-200 bg-red-50 p-3 text-sm font-medium text-red-800"
        >
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-red-700" aria-hidden="true" />
          <span>{submitError}</span>
        </div>
      )}

      <PasswordField
        id={`${mode}-current-password`}
        name="current_password"
        label={t.currentPasswordLabel}
        autoComplete="current-password"
        required
        value={formData.current_password}
        onChange={handleChange}
        error={errors.current_password}
        placeholder="********"
      />

      <PasswordField
        id={`${mode}-new-password`}
        name="password"
        label={t.newPasswordLabel}
        autoComplete="new-password"
        required
        value={formData.password}
        onChange={handleChange}
        error={errors.password}
        helpText={t.passwordHelp}
        placeholder="********"
      />

      <PasswordField
        id={`${mode}-confirm-password`}
        name="password_confirmation"
        label={t.confirmPasswordLabel}
        autoComplete="new-password"
        required
        value={formData.password_confirmation}
        onChange={handleChange}
        error={errors.password_confirmation}
        placeholder="********"
      />

      <button
        type="submit"
        disabled={isSubmitting}
        className={cn(
          'focus-ring inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-md px-4 text-sm font-bold text-white shadow-xs transition',
          isSubmitting
            ? 'cursor-not-allowed bg-foundation-400'
            : 'bg-foundation-600 hover:bg-foundation-900',
        )}
      >
        {isSubmitting ? (
          <>
            <Loader2 className="h-4 w-4 animate-spin" aria-hidden="true" />
            <span>{t.saving}</span>
          </>
        ) : (
          <>
            <KeyRound className="h-4 w-4" aria-hidden="true" />
            <span>{mode === 'forced' ? t.submitForced : t.submitSelf}</span>
          </>
        )}
      </button>
    </form>
  );
}
