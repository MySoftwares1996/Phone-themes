# Settings → Movement and touch → Apps open: opensby.py 0|1|2 (out of its icon, in a circle, phone's own way); and Light or dark back to Automatic
from t_fix import *
import t_adv
sh("am force-stop com.phonethemes.launcher"); f='/data/data/com.phonethemes.launcher/shared_prefs/launcher_kit.xml'
want=['icon','reveal','phone'][int(sys.argv[1])]
sh(f"sed -i 's/&quot;appsOpen&quot;:&quot;[a-z]*&quot;/\\&quot;appsOpen\\&quot;:\\&quot;{want}\\&quot;/; s/themeMode\\\">dark/themeMode\\\">auto/' {f}")
print(sh(f"grep -o 'appsOpen[^,]*' {f}; grep -o 'themeMode[^/]*' {f}; ls -la {f}"))
