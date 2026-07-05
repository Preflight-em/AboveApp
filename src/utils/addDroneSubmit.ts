import type { NewDroneInput } from '@/stores/droneStore';
import { getAddDroneSaveNotices, type AddDroneNotice } from '@/utils/addDroneNotices';

export type AddDroneFormFieldKey = 'name' | 'makeModel' | 'weightGrams';
export type AddDroneFormData = Record<AddDroneFormFieldKey, string> & {
  registrationNumber: string;
};
export type AddDroneFormErrors = Partial<Record<AddDroneFormFieldKey, string>>;

export type AddDroneSubmitResult =
  | { status: 'invalid'; errors: AddDroneFormErrors }
  | { status: 'notices'; fields: NewDroneInput; notices: AddDroneNotice[] }
  | { status: 'saved'; fields: NewDroneInput };

/** Parses a positive gram value from free text; returns null when invalid. */
export function parseAddDroneWeightGrams(raw: string): number | null {
  const n = Number(raw.trim());
  return Number.isFinite(n) && n > 0 ? n : null;
}

/** Splits a "DJI Mini 4 Pro" string into manufacturer + model (first token = maker). */
export function splitAddDroneMakeModel(s: string): { manufacturer: string; model: string } {
  const t = s.trim();
  const sp = t.indexOf(' ');
  if (sp < 0) return { manufacturer: t, model: '' };
  return { manufacturer: t.slice(0, sp), model: t.slice(sp + 1).trim() };
}

export function validateAddDroneForm(form: AddDroneFormData): {
  errors: AddDroneFormErrors;
  weightGrams: number | null;
} {
  const errors: AddDroneFormErrors = {};

  if (!form.name.trim()) errors.name = 'יש להזין שם לרחפן';
  if (!form.makeModel.trim()) errors.makeModel = 'יש לבחור יצרן ודגם';

  const weightGrams = parseAddDroneWeightGrams(form.weightGrams);
  if (!form.weightGrams.trim()) errors.weightGrams = 'יש להזין משקל';
  else if (weightGrams === null) errors.weightGrams = 'המשקל חייב להיות מספר חיובי';

  return { errors, weightGrams };
}

export function buildAddDroneInput(
  form: AddDroneFormData,
  weightGrams: number,
): NewDroneInput {
  const { manufacturer, model } = splitAddDroneMakeModel(form.makeModel);

  return {
    name: form.name.trim(),
    manufacturer,
    model,
    weightGrams,
    registrationNumber: form.registrationNumber.trim() || null,
  };
}

export function submitAddDroneForm(input: {
  form: AddDroneFormData;
  isEditing: boolean;
  licenseType: string | null | undefined;
  saveDrone: (fields: NewDroneInput) => void;
  showNotices: (notices: AddDroneNotice[], onComplete: () => void) => void;
}): AddDroneSubmitResult {
  const { errors, weightGrams } = validateAddDroneForm(input.form);

  if (Object.values(errors).some(Boolean) || weightGrams === null) {
    return { status: 'invalid', errors };
  }

  const fields = buildAddDroneInput(input.form, weightGrams);

  if (!input.isEditing) {
    const notices = getAddDroneSaveNotices({
      droneDraft: fields,
      licenseType: input.licenseType,
    });

    if (notices.length > 0) {
      input.showNotices(notices, () => input.saveDrone(fields));
      return { status: 'notices', fields, notices };
    }
  }

  input.saveDrone(fields);
  return { status: 'saved', fields };
}
