from pathlib import Path
from html.parser import HTMLParser
from urllib.parse import urlsplit
root=Path(__file__).resolve().parents[1]/'website'
class Parser(HTMLParser):
    def __init__(self): super().__init__();self.links=[]
    def handle_starttag(self,tag,attrs):
        for key,val in attrs:
            if key in ('src','href') and val:self.links.append(val)
count=0
for file in root.glob('*.html'):
    p=Parser();p.feed(file.read_text(encoding='utf8'))
    for link in p.links:
        u=urlsplit(link)
        if not u.scheme and not u.netloc and u.path:
            assert (file.parent/u.path).is_file(),(file,link)
            count+=1
print(f'{len(list(root.glob("*.html")))} HTML pages; {count} local links/assets verified')
