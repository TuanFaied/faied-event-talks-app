import re
import logging
import requests
import xml.etree.ElementTree as ET
from bs4 import BeautifulSoup
from flask import Flask, render_template, jsonify, request

# Set up logging
logging.basicConfig(level=logging.INFO, format='%(asctime)s - %(levelname)s - %(message)s')
logger = logging.getLogger(__name__)

app = Flask(__name__)

FEED_URL = "https://docs.cloud.google.com/feeds/bigquery-release-notes.xml"
HEADERS = {'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36'}

def clean_html_content(content_html):
    """
    Cleans up HTML inside updates, ensuring links open in a new tab
    and classes are added for styling.
    """
    soup = BeautifulSoup(content_html, 'html.parser')
    for a in soup.find_all('a'):
        a['target'] = '_blank'
        a['rel'] = 'noopener noreferrer'
        a['class'] = 'release-link'
    return str(soup)

def parse_feed():
    """
    Fetches the BigQuery release notes XML feed and parses it into
    individual, structured updates.
    """
    logger.info(f"Fetching release notes from {FEED_URL}")
    try:
        response = requests.get(FEED_URL, headers=HEADERS, timeout=10)
        response.raise_for_status()
    except Exception as e:
        logger.error(f"Error fetching feed: {e}")
        raise RuntimeError(f"Failed to fetch release notes: {str(e)}")

    try:
        root = ET.fromstring(response.content)
    except Exception as e:
        logger.error(f"Error parsing XML: {e}")
        raise ValueError(f"Failed to parse XML feed: {str(e)}")

    # Handle Atom namespace
    ns = {'atom': 'http://www.w3.org/2005/Atom'}
    entries = root.findall('.//atom:entry', ns)
    
    all_updates = []
    
    for entry in entries:
        title_elem = entry.find('atom:title', ns)
        updated_elem = entry.find('atom:updated', ns)
        content_elem = entry.find('atom:content', ns)
        id_elem = entry.find('atom:id', ns)
        
        date_str = title_elem.text.strip() if title_elem is not None else "Unknown Date"
        updated_str = updated_elem.text.strip() if updated_elem is not None else ""
        content_html = content_elem.text if content_elem is not None else ""
        id_val = id_elem.text.strip() if id_elem is not None else ""
        
        # Base ID from the entry ID
        base_id = id_val.split('#')[-1] if '#' in id_val else id_val.split('/')[-1]
        base_id = re.sub(r'[^a-zA-Z0-9_-]', '_', base_id)
        
        # Parse content html into individual updates based on H3 tags
        soup = BeautifulSoup(content_html, 'html.parser')
        h3s = soup.find_all('h3')
        
        if not h3s:
            # If no H3 tags are found, wrap the entire content as a general update
            clean_html = clean_html_content(content_html)
            text_content = re.sub(r'\s+', ' ', soup.get_text().strip())
            all_updates.append({
                "id": f"{base_id}_0",
                "date": date_str,
                "updated": updated_str,
                "type": "General",
                "content_html": clean_html,
                "summary_text": text_content
            })
            continue
            
        for i, h3 in enumerate(h3s):
            update_type = h3.get_text().strip()
            
            # Gather all sibling nodes until the next h3
            sibling_content = []
            curr = h3.next_sibling
            while curr and curr.name != 'h3':
                sibling_content.append(str(curr))
                curr = curr.next_sibling
                
            update_html = "".join(sibling_content).strip()
            clean_html = clean_html_content(update_html)
            
            # Plain text extraction for tweet preview
            sub_soup = BeautifulSoup(update_html, 'html.parser')
            text_content = re.sub(r'\s+', ' ', sub_soup.get_text().strip())
            
            all_updates.append({
                "id": f"{base_id}_{i}",
                "date": date_str,
                "updated": updated_str,
                "type": update_type,
                "content_html": clean_html,
                "summary_text": text_content
            })
            
    return all_updates

@app.route('/')
def index():
    return render_template('index.html')

@app.route('/api/release-notes')
def get_release_notes():
    try:
        updates = parse_feed()
        return jsonify({
            "status": "success",
            "count": len(updates),
            "updates": updates
        })
    except Exception as e:
        logger.exception("Failed to get release notes")
        return jsonify({
            "status": "error",
            "message": str(e)
        }), 500

if __name__ == '__main__':
    # Run the server on port 5000
    app.run(debug=True, host='0.0.0.0', port=5000)
