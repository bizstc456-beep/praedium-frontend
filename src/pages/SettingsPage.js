import React, { useState, useEffect } from 'react';
import AppShell from '../components/AppShell';
import LanguageToggle from '../components/LanguageToggle';
import { supabase } from '../utils/supabaseClient';
import { useTranslation } from 'react-i18next';
import { apiRequest } from '../utils/api';
import SignatureSettings from '../components/SignatureSettings';
import EtransferSettings from '../components/EtransferSettings';
import SettingsRow, { SettingsGroup } from '../components/SettingsRow';
import TeamSettings from '../components/TeamSettings';
import ApiKeysSettings from '../components/ApiKeysSettings';
import { useTeamMember } from '../utils/teamContext';

export default function SettingsPage() {
  const { t } = useTranslation();
  const teamMember = useTeamMember();
  const [exporting, setExporting] = useState(false);
  const [requesting, setRequesting] = useState(false);
  const [deletionStatus, setDeletionStatus] = useState(null);
  const [error, setError] = useState('');
  const [phone, setPhone] = useState('');
  const [loadingPhone, setLoadingPhone] = useState(true);
  const [savingPhone, setSavingPhone] = useState(false);
  const [phoneSaved, setPhoneSaved] = useState(false);
  const [email, setEmail] = useState('');
  const [sendingReset, setSendingReset] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [savingLanguage, setSavingLanguage] = useState(false);
  const [languageSaved, setLanguageSaved] = useState(false);
  const [referral, setReferral] = useState(null);
  const [loadingReferral, setLoadingReferral] = useState(true);
  const [referralCopied, setReferralCopied] = useState(false);
  useEffect(() => {
    const loadAccount = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          setLoadingPhone(false);
          return;
        }
        setEmail(session.user.email || '');
        const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/account`, {
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
        setPhone(data.phone || '');
        if (data.deletion_requested_at) {
          setDeletionStatus({ already_requested: true, deletion_requested_at: data.deletion_requested_at });
        }
      } catch (err) {
        console.error('Load account error:', err);
      } finally {
        setLoadingPhone(false);
      }
    };
    loadAccount();
  }, []);
  useEffect(() => {
    const loadReferral = async () => {
      try {
        const { data: { session } } = await supabase.auth.getSession();
        if (!session) {
          setLoadingReferral(false);
          return;
        }
        const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/referral/me`, {
          headers: { Authorization: `Bearer ${session.access_token}` }
        });
        setReferral(data);
      } catch (err) {
        console.error('Load referral info error:', err);
      } finally {
        setLoadingReferral(false);
      }
    };
    loadReferral();
  }, []);
  const handleCopyReferralCode = async () => {
    if (!referral?.referral_code) return;
    try {
      await navigator.clipboard.writeText(referral.referral_code);
      setReferralCopied(true);
      setTimeout(() => setReferralCopied(false), 2000);
    } catch (err) {
      console.error('Copy referral code error:', err);
    }
  };
  const handleSavePhone = async () => {
    setError('');
    setPhoneSaved(false);
    setSavingPhone(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        alert(t('settings.pleaseLogIn'));
        return;
      }
      const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/account`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ phone })
      });
      setPhone(data.phone || '');
      setPhoneSaved(true);
    } catch (err) {
      console.error('Save phone error:', err);
      setError(err.message || t('settings.savePhoneGenericError'));
    } finally {
      setSavingPhone(false);
    }
  };
  const handleSendPasswordReset = async () => {
    setError('');
    setResetSent(false);
    setSendingReset(true);
    try {
      if (!email) {
        alert(t('settings.pleaseLogIn'));
        return;
      }
      const { error } = await supabase.auth.resetPasswordForEmail(email, {
        redirectTo: `${window.location.origin}/reset-password`,
      });
      if (error) throw error;
      setResetSent(true);
    } catch (err) {
      console.error('Password reset error:', err);
      setError(t('settings.passwordResetError'));
    } finally {
      setSendingReset(false);
    }
  };

  const handleLanguageChange = async (lang) => {
    setError('');
    setLanguageSaved(false);
    setSavingLanguage(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) return;
      await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/account`, {
        method: 'PUT',
        headers: {
          Authorization: `Bearer ${session.access_token}`,
          'Content-Type': 'application/json'
        },
        body: JSON.stringify({ preferred_language: lang })
      });
      setLanguageSaved(true);
    } catch (err) {
      console.error('Save language error:', err);
      setError(err.message || t('settings.saveLanguageFailed'));
    } finally {
      setSavingLanguage(false);
    }
  };

  const handleExport = async () => {
    setError('');
    setExporting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        alert(t('settings.pleaseLogIn'));
        return;
      }
      const response = await fetch(`${process.env.REACT_APP_BACKEND_URL}/api/account/export`, {
        headers: { Authorization: `Bearer ${session.access_token}` }
      });
      if (!response.ok) throw new Error('Failed to generate export');
      const blob = await response.blob();
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `praedium-account-export-${new Date().toISOString().slice(0, 10)}.json`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.URL.revokeObjectURL(url);
    } catch (err) {
      console.error('Export error:', err);
      setError(t('settings.exportError'));
    } finally {
      setExporting(false);
    }
  };

  const handleDeleteRequest = async () => {
    const confirmed = window.confirm(t('settings.deleteConfirm'));
    if (!confirmed) return;

    setError('');
    setRequesting(true);
    try {
      const { data: { session } } = await supabase.auth.getSession();
      if (!session) {
        alert(t('settings.pleaseLogIn'));
        return;
      }
      const data = await apiRequest(`${process.env.REACT_APP_BACKEND_URL}/api/account/delete-request`, {
        method: 'POST',
        headers: { Authorization: `Bearer ${session.access_token}` }
      });
      setDeletionStatus(data);
    } catch (err) {
      console.error('Delete request error:', err);
      setError(err.message || t('settings.deleteRequestError'));
    } finally {
      setRequesting(false);
    }
  };

  return (
    <AppShell active="settings">
      <div className="pd-settings">
        <div className="pd-page-header">
          <h1>{t('settings.title')}</h1>
          <p>{t('settings.subtitle')}</p>
        </div>

        {error && <div className="pd-alert" style={{ marginBottom: 20 }}>{error}</div>}

        <SettingsGroup title={t('settings.groupAccount')}>
          <SettingsRow title={t('settings.emailSectionTitle')} description={t('settings.emailSectionDescription')}>
            <p className="pd-set-value">{email || '—'}</p>
          </SettingsRow>

          <SettingsRow title={t('settings.languageSectionTitle')} description={t('settings.languageSectionDescription')}>
            <div className="pd-set-actions">
              <LanguageToggle onChange={handleLanguageChange} />
              {savingLanguage && <span className="pd-set-muted">{t('settings.saving')}</span>}
              {languageSaved && !savingLanguage && <span className="pd-set-ok">{t('settings.saved')}</span>}
            </div>
          </SettingsRow>

          {teamMember && (
            <SettingsRow title={t('team.youAreMember')} description={t(`team.memberDescription_${teamMember.role}`, { owner: teamMember.owner_name })}>
              <p className="pd-set-value">{t(`team.role_${teamMember.role}`)}</p>
            </SettingsRow>
          )}

          {!teamMember && (
          <SettingsRow title={t('settings.phoneSectionTitle')} description={t('settings.phoneSectionDescription')}>
            {loadingPhone ? <p className="pd-set-muted">{t('settings.loading')}</p> : (
              <>
                <label className="pd-visually-hidden" htmlFor="settings-phone">{t('settings.phoneSectionTitle')}</label>
                <input
                  id="settings-phone"
                  className="pd-input"
                  type="tel"
                  value={phone}
                  onChange={(e) => { setPhone(e.target.value); setPhoneSaved(false); }}
                  placeholder="+1 514 555 0123"
                />
                <div className="pd-set-actions">
                  <button type="button" className="pd-btn pd-btn-secondary" onClick={handleSavePhone} disabled={savingPhone}>
                    {savingPhone ? t('settings.saving') : t('settings.saveButton')}
                  </button>
                  {phoneSaved && <span className="pd-set-ok">{t('settings.saved')}</span>}
                </div>
              </>
            )}
          </SettingsRow>
          )}

          <SettingsRow title={t('settings.passwordSectionTitle')} description={t('settings.passwordSectionDescription')}>
            <div className="pd-set-actions">
              <button type="button" className="pd-btn pd-btn-secondary" onClick={handleSendPasswordReset} disabled={sendingReset}>
                {sendingReset ? t('settings.sending') : t('settings.changePasswordButton')}
              </button>
            </div>
            {resetSent && <p className="pd-set-ok">{t('settings.resetSentMessage', { email })}</p>}
          </SettingsRow>
        </SettingsGroup>

        {teamMember === null && (
          <>
            <SettingsGroup title={t('settings.groupDocuments')}>
              <SignatureSettings />
              <EtransferSettings />
            </SettingsGroup>

            <SettingsGroup title={t('settings.groupTeam')}>
              <TeamSettings />
              <ApiKeysSettings />
            </SettingsGroup>
          </>
        )}

        {teamMember === null && !loadingReferral && referral && (
          <SettingsGroup title={t('settings.referralSectionTitle')}>
            <SettingsRow title={t('settings.referralCodeTitle')} description={t('settings.referralSectionDescription')}>
              <div className="pd-set-actions">
                <code className="pd-set-code">{referral.referral_code}</code>
                <button type="button" className="pd-btn pd-btn-secondary" onClick={handleCopyReferralCode}>
                  {referralCopied ? t('settings.referralCopied') : t('settings.referralCopyButton')}
                </button>
              </div>
              <p className="pd-set-muted">
                {t('settings.referralStats', { referred: referral.referred_count, rewarded: referral.rewarded_count })}
              </p>
              <a className="pd-link-btn" href="https://praedium.pro/referral/" target="_blank" rel="noopener noreferrer">
                {t('settings.referralLearnMore')} →
              </a>
            </SettingsRow>
          </SettingsGroup>
        )}

        {teamMember === null && (
        <SettingsGroup title={t('settings.groupData')}>
          <SettingsRow title={t('settings.exportSectionTitle')} description={t('settings.exportSectionDescription')}>
            <div className="pd-set-actions">
              <button type="button" className="pd-btn pd-btn-secondary" onClick={handleExport} disabled={exporting}>
                {exporting ? t('settings.preparingExport') : t('settings.exportButton')}
              </button>
            </div>
          </SettingsRow>

          <SettingsRow title={t('settings.deleteSectionTitle')} description={t('settings.deleteSectionDescription')}>
            {deletionStatus ? (
              <p className="pd-set-value">
                {deletionStatus.already_requested
                  ? t('settings.deletionAlreadyRequested', { date: new Date(deletionStatus.deletion_requested_at).toLocaleDateString() })
                  : t('settings.deletionRequested', { date: new Date(deletionStatus.deletion_requested_at).toLocaleDateString() })}
              </p>
            ) : (
              <div className="pd-set-actions">
                <button type="button" className="pd-btn pd-btn-danger-outline" onClick={handleDeleteRequest} disabled={requesting}>
                  {requesting ? t('settings.submittingRequest') : t('settings.deleteRequestButton')}
                </button>
              </div>
            )}
          </SettingsRow>
        </SettingsGroup>
        )}
      </div>
    </AppShell>
  );
}
