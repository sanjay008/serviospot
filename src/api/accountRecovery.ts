export type TicketFields = { login_detail: string; email: string; phone: string; country_code: string; name: string; message: string; subject?: string };
export type TicketReply = { ticket_number: string; ticket_id?: number; status?: string };

export function ticketIdentity(input: string, defaultCode = '') {
  const detail = input.trim();
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(detail)) {
    return { login_detail: detail, email: detail, phone: '', country_code: '' };
  }
  const compact = detail.replace(/[\s().-]/g, '').replace(/^00/, '+');
  // Match the Netherlands and India calling codes supported by CountryCodePicker.
  const international = /^\+(31|91)(\d+)$/.exec(compact);
  const country_code = international?.[1] ?? defaultCode;
  const phone = (international?.[2] ?? compact).replace(/^0+/, '');
  if (!country_code || !/^\d{6,15}$/.test(phone)) return null;
  return { login_detail: '+' + country_code + phone, email: '', phone, country_code };
}

export function recoveryFailure(path: string, http: number, reply: Record<string, unknown> | null) {
  const data = reply?.data as Record<string, unknown> | undefined;
  const code = Number(reply?.status_code ?? http);
  if (/^(?:api\/)?login_new2?$/.test(path)) {
    if (http === 403 || code === 403 || data?.account_deleted === true) {
      return { status: 403, message: 'Your account has been deleted. Please contact admin.' };
    }
  }
  if (path.endsWith('serviospot/deleteAccount') && (http === 502 || code === 502)) {
    return { status: 502, message: 'The account was not deleted. Please try again.' };
  }
  if (path.endsWith('serviospot/deleteAccount') &&
      (http !== 200 || code !== 200 || reply?.status !== true || data?.account_deleted !== true)) {
    return { status: code, message: 'Account deletion was not confirmed. Please try again.' };
  }
  if (path.endsWith('serviospot/contactAdmin') &&
      (http !== 201 || code !== 201 || reply?.status !== true || typeof data?.ticket_number !== 'string' || !data.ticket_number.trim())) {
    return { status: code, message: 'Ticket submission could not be confirmed.' };
  }
  return null;
}
