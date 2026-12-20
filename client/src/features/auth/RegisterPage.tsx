import { useState, type ChangeEvent, type FormEvent } from 'react';
import { Link } from 'react-router';
import { Button } from '../../components/ui/Button';
import { FormAlert } from '../../components/ui/FormAlert';
import { TextField } from '../../components/ui/TextField';
import { hasErrors, splitServerErrors, type FieldErrors } from '../../lib/formErrors';
import { AuthCard } from './AuthCard';
import { useRegister } from './hooks';
import { REGISTER_FIELDS, validateRegister, type RegisterValues } from './validation';

const EMPTY: RegisterValues = { name: '', email: '', password: '', confirmPassword: '' };

export function RegisterPage() {
  const register = useRegister();
  const [values, setValues] = useState<RegisterValues>(EMPTY);
  const [errors, setErrors] = useState<FieldErrors<keyof RegisterValues>>({});
  const [formError, setFormError] = useState<string | null>(null);

  const onChange = (event: ChangeEvent<HTMLInputElement>) => {
    const field = event.target.name as keyof RegisterValues;
    setValues((prev) => ({ ...prev, [field]: event.target.value }));
    setErrors((prev) => ({ ...prev, [field]: undefined }));
  };

  const onSubmit = (event: FormEvent) => {
    event.preventDefault();
    setFormError(null);
    const clientErrors = validateRegister(values);
    setErrors(clientErrors);
    if (hasErrors(clientErrors)) return;

    const { confirmPassword: _confirm, ...body } = values;
    register.mutate(body, {
      onError: (error) => {
        const server = splitServerErrors(error, REGISTER_FIELDS);
        setErrors(server.fieldErrors);
        setFormError(server.formError);
      },
    });
  };

  return (
    <AuthCard
      title="Create your account"
      footer={
        <>
          Already registered?{' '}
          <Link to="/login" className="font-medium text-indigo-700 underline">
            Sign in
          </Link>
        </>
      }
    >
      <form noValidate onSubmit={onSubmit} className="space-y-4">
        <FormAlert message={formError} />
        <TextField
          label="Full name"
          name="name"
          autoComplete="name"
          value={values.name}
          onChange={onChange}
          error={errors.name}
        />
        <TextField
          label="Email"
          name="email"
          type="email"
          autoComplete="email"
          value={values.email}
          onChange={onChange}
          error={errors.email}
        />
        <TextField
          label="Password"
          name="password"
          type="password"
          autoComplete="new-password"
          hint="At least 8 characters, with a letter and a number."
          value={values.password}
          onChange={onChange}
          error={errors.password}
        />
        <TextField
          label="Confirm password"
          name="confirmPassword"
          type="password"
          autoComplete="new-password"
          value={values.confirmPassword}
          onChange={onChange}
          error={errors.confirmPassword}
        />
        <Button
          type="submit"
          className="w-full"
          loading={register.isPending}
          loadingText="Creating account…"
        >
          Create account
        </Button>
        <p className="text-xs text-slate-500">
          New accounts are student accounts. Faculty and admin access is granted by campus
          administrators.
        </p>
      </form>
    </AuthCard>
  );
}
