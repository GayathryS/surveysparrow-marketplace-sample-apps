exports = {
  onSubmissionComplete: async function (args) {
    try {
      const hsToken = (await $Iparams.get('hubspot_access_token')).hubspot_access_token;
      const threshold = Number((await $Iparams.get('nps_threshold')).nps_threshold);
      const npsProp = (await $Iparams.get('hubspot_nps_property')).hubspot_nps_property;
      const lastSurveyProp = (await $Iparams.get('hubspot_last_survey_property')).hubspot_last_survey_property;
      const createIfMissing = !!(await $Iparams.get('create_if_missing')).create_if_missing;

      const email = args?.data?.contact?.email;
      const surveyId = args?.data?.survey_id || args?.data?.survey?.id;
      const npsScore = getNpsScore(args?.data);
      if (typeof npsScore !== 'number') return;
      if (npsScore < threshold) return;
      if (!email) return;

      const headers = {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${hsToken}`
      };

      const searchBody = {
        filterGroups: [
          {
            filters: [
              {
                propertyName: 'email',
                operator: 'EQ',
                value: email
              }
            ]
          }
        ],
        properties: ['email'],
        limit: 1
      };

      const searchRes = await $Fetch.post('https://api.hubapi.com/crm/v3/objects/contacts/search', searchBody, { headers });
      const found = searchRes?.data?.results?.[0];

      const properties = {};
      properties[npsProp] = npsScore;
      if (surveyId) properties[lastSurveyProp] = String(surveyId);

      if (found && found.id) {
        await $Fetch.patch(`https://api.hubapi.com/crm/v3/objects/contacts/${found.id}`, { properties }, { headers });
        return;
      }

      if (createIfMissing) {
        await $Fetch.post('https://api.hubapi.com/crm/v3/objects/contacts', { properties: { email, ...properties } }, { headers });
      }
    } catch (error) {
      console.log('HubSpot upsert error', error?.response ? error.response.data : error?.message);
    }
  }
};

function getNpsScore(data) {
  if (!data) return null;
  if (typeof data?.nps?.score === 'number') return data.nps.score;
  const answers = Array.isArray(data.answers) ? data.answers : [];
  for (let i = 0; i < answers.length; i++) {
    const a = answers[i];
    if (typeof a?.answer === 'number' && a.answer >= 0 && a.answer <= 10) return a.answer;
    if (typeof a?.answer === 'string' && /^\d+$/.test(a.answer)) {
      const num = Number(a.answer);
      if (num >= 0 && num <= 10) return num;
    }
  }
  return null;
}

