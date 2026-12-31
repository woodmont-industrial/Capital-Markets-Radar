"""Scheduled refresh for AI assistants: reads the state layouts correctly, refuses bad data, records real changes."""
import importlib.util, pathlib, sys, types, unittest
ROOT=pathlib.Path(__file__).resolve().parents[1]
def load(name):
    spec=importlib.util.spec_from_file_location(name.replace('-','_'),ROOT/'scripts'/(name+'.py')); m=importlib.util.module_from_spec(spec); spec.loader.exec_module(m); return m
SALES=load('build-nj-sales')
def line(**f):
    b=bytearray(b' '*663)
    for (a,z),v in f.values(): b[a-1:z]=v.ljust(z-a+1).encode()
    return bytes(b)
def sale(cls='4B',**x):
    f=dict(d=((1,4),'1201'),p=((47,55),'012500000'),loc=((298,322),'1 MAIN ST'),deed=((339,344),'261117'),rec=((345,350),'261201'),b=((351,355),'00478'),bs=((356,359),'02'),l=((360,364),'00001'),u=((34,34),'U'),sf=((657,663),'0050000'),c=((627,629),cls)); f.update(x); return line(**f)
class Sales(unittest.TestCase):
    def test_reads_the_published_layout(self):
        s=SALES.parse(sale()); self.assertEqual((s['parcel'],s['deed'],s['price'],s['sf'],s['usable']),('1201_478.02_1','2026-11-17',12500000,50000,True))
    def test_skips_other_classes_bad_dates_and_wrong_width(self):
        self.assertIsNone(SALES.parse(sale('2'))); self.assertIsNone(SALES.parse(sale(deed=((339,344),'261399')))); self.assertIsNone(SALES.parse(sale()[:-1]))
    def test_follows_the_year_rollover(self):
        h=''.join(f'<a href="statdata/{n}.zip">' for n in ('YTDSR1A2028','Sales2025','Sales2027','Sales2026')); self.assertEqual(SALES.links(h),['statdata/YTDSR1A2028.zip','statdata/Sales2027.zip','statdata/Sales2026.zip'])
        with self.assertRaises(ValueError): SALES.links('<a href="other.zip">')
class Workflow(unittest.TestCase):
    def test_tests_run_before_the_commit_and_only_data_is_committed(self):
        w=(ROOT/'.github/workflows/refresh-ai-data.yml').read_text(); self.assertLess(w.index('npm test'),w.index('git commit')); self.assertIn("git add -- assets/data/nj-industrial assets/data/nj-industrial-sales.json ai llms.txt",w); self.assertNotIn('--force',w)
try: import shapely
except ImportError: shapely=None
@unittest.skipUnless(shapely,'shapely is installed only where the parcel copy is rebuilt')
class Changes(unittest.TestCase):
    def test_reports_new_gone_and_newly_deeded(self):
        p=lambda k,d='200101',a=5:{'PAMS_PIN':k,'CALC_ACRE':a,'DEED_DATE':d}
        c=load('build-nj-snapshot').compare({'a':p('a'),'b':p('b')},{'a':p('a','260101'),'c':p('c'),'d':p('d',a=1)}); self.assertEqual(c['counts'],{'added':1,'removed':1,'newDeeds':1})
if __name__=='__main__': unittest.main()
