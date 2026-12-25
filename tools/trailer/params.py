"""Every field a plan can set, from the engine's own JSON Schema, with values from the demo households.
Usage: python3 params.py schema.json ../../examples data/params.json"""
import json, re, sys
s = json.load(open(sys.argv[1])); D = s['$defs']
SKIP = {'id', 'name', 'description', 'schema_version', 'person', 'owner', 'property_id', 'joins', 'child', 'job'}
GROUP = {
 'Career': 'Income IncomeKind WageGrowth CareerRisk Bonus Commission EquityGrant EmployerPlan FallbackWage BusinessFailure AfterFailure IncomeChangeKind JobSearch JobMobility Cola When',
 'Family': 'Child College Arrival CollegeCost AdultSupport ParentalLeave DivorceRisk Support Parent CareSupport Household Person Location LifePolicy PolicyKind Vehicle VehicleFinancing Spending BudgetItem RetirementChange SpendingTarget SpendingChangeKind',
 'Home': 'Property PropertyUse RentalDynamics Mortgage MortgageKind Assessment Debt DebtPolicy CashOutRefinance MortgagePrepayment HomeEquityBorrowing ReverseMortgageOpen Downsize DownsizeWhen Financing',
 'Taxes': 'TaxModel TaxKind PolicyRisk WithdrawalOrder SocialSecurityHaircut',
 'Health': 'Healthcare EarlyRetirementCoverage DisabilityRisk LtdInsurance LtcInsurance InflationRider Longevity SocialSecurity SocialSecurityBasis Claiming',
 'Startup equity': 'PrivateCompany EquityHolding HoldingKind EquityPolicy OutcomeRow TenderOffers EquityCompany EquityKind ExitTiming SellDown SingleStock StockRuin',
 'Retirement': 'RetirementPlan RetirementTrigger RetirementConfirmation OneMoreYear SpendingRule ReturnToWork',
}
G = {d: g for g, ds in GROUP.items() for d in ds.split()}
vals = {}
def scan(v):
    if isinstance(v, dict):
        for k, x in v.items():
            if isinstance(x, (int, float, str)) and k not in vals: vals[k] = x
            scan(x)
    elif isinstance(v, list): [scan(x) for x in v]
for e in ['full-life', 'startup-employee', 'dual-income-family', 'side-hustle-landlord', 'early-career-saver']: scan(json.load(open(f'{sys.argv[2]}/{e}.json')))
is_enum = lambda d: 'enum' in d or ('oneOf' in d and all('const' in x or 'enum' in x for x in d['oneOf']))
leaf, seen = {}, set()
def walk(owner, field, q):
    if '$ref' in q:
        r = q['$ref'].split('/')[-1]; d = D[r]
        if is_enum(d): leaf[(owner, field)] = 'enum'; return
        if r not in seen: seen.add(r); walk(r, None, d)
        return
    nested = False
    for k in ('anyOf', 'oneOf', 'allOf'):
        for x in q.get(k, []): nested = True; walk(owner, field, x)
    for p, x in q.get('properties', {}).items(): nested = True; walk(owner, p, x)
    if isinstance(q.get('items'), dict): nested = True; walk(owner, field, q['items'])
    if isinstance(q.get('additionalProperties'), dict): nested = True; walk(owner, field, q['additionalProperties'])
    if not nested and 'const' not in q and q.get('type') != 'null' and field: leaf[(owner, field)] = q.get('type')
walk('Profile', None, s)
WORDS = {'401k': '401(k)', 'aca': 'ACA', 'hsa': 'HSA', 'qcd': 'QCD', 'ltv': 'LTV', 'cape': 'CAPE', 'cpi': 'CPI', 'ss': 'Social Security', 'amt': 'AMT', 'qsbs': 'QSBS', '409a': '409A', 'fmv': 'fair value', 'ira': 'IRA', 'hoa': 'HOA', 'us': 'US', 'intl': "int'l", 'fra': 'full age', 'iso': 'ISO'}
def label(f):
    t = ' '.join(WORDS.get(w, w) for w in f.split('_')); return t[0].upper() + t[1:]
def full(o, f):
    if len(f) > 13 or f.count('_') >= 2: return label(f)
    own = re.sub('(?<!^)(?=[A-Z])', ' ', re.sub('(Kind|Model|Plan|Row|Settings|Policy)$', '', o)).lower()
    if set(own.split()) & set(f.split('_')): return label(f)
    return (own[0].upper() + own[1:] + ' ' + (label(f) if label(f)[1:2].isupper() else label(f)[0].lower() + label(f)[1:]))
def show(f, v):
    if isinstance(v, bool): return 'On' if v else 'Off'
    if isinstance(v, str): return v.replace('_', ' ')[:16].capitalize() if not re.match(r'\d{4}-', v) else v
    if v is None: return ''
    if re.search('month|years|age|days|delay|elimination|cape|half_life', f) and not re.search('monthly|probability|percentile', f): return f'{v:g}'
    if abs(v) >= 1000: return f'${v:,.0f}'
    if 0 < abs(v) <= 1.0 and isinstance(v, float): return f'{v * 100:.3g}%'
    return f'{v:g}'
out = [dict(g=G.get(o, 'Markets'), l=full(o, f), v=show(f, vals.get(f))) for (o, f) in leaf if f not in SKIP]
json.dump(dict(count=len(out), params=out), open(sys.argv[3], 'w'), separators=(',', ':'))
from collections import Counter
print(len(out), Counter(p['g'] for p in out)); print([(p['l'], p['v']) for p in out][::7])
