import re
from playwright.sync_api import sync_playwright
B="http://localhost:5173"
errs=[]
def code():
    return re.findall(r"anmodningskode (\d{6})", open(__import__("sys").argv[1] if len(__import__("sys").argv)>1 else "/tmp/api.log").read())[-1]
with sync_playwright() as p:
    br=p.chromium.launch(); ctx=br.new_context(viewport={"width":400,"height":860}); pg=ctx.new_page()
    pg.on("pageerror", lambda e: errs.append(str(e)))
    pg.goto(B+"/log-ind?til=/app/send"); pg.get_by_role("button", name="Fortsæt med MitID").click()
    pg.wait_for_url("**/test-mitid-dev**"); pg.get_by_role("button", name="Inge Marie Hansen").click()
    pg.wait_for_url("**/velkommen**"); pg.get_by_role("button", name="Fortsæt").click()
    pg.get_by_label("Visningsnavn").fill("Inge"); pg.get_by_role("checkbox").nth(0).check(); pg.get_by_role("checkbox").nth(1).check()
    pg.get_by_role("button", name="Gem og fortsæt").click(); pg.get_by_role("button", name="Spring over").click()
    pg.wait_for_url("**/app/send"); pg.get_by_label("Modtagerens mobilnummer").fill("22334455")
    pg.get_by_role("button", name="Videre").click(); pg.get_by_label("Din besked").wait_for()
    pg.get_by_role("button", name="Videre").click(); pg.get_by_role("button", name="Videre").click()
    pg.get_by_role("button", name="Send anmodning").click()
    pg.wait_for_url("**/test-mitid-dev**"); pg.get_by_role("button", name="Inge Marie Hansen").click()
    pg.wait_for_url("**/app/anmodninger/**"); pg.get_by_text("Anmodningen er sendt").wait_for(); print("sender ok")
    rc=br.new_context(viewport={"width":400,"height":860}); rp=rc.new_page(); rp.on("pageerror", lambda e: errs.append(str(e)))
    rp.goto(B+"/svar"); rp.get_by_label("Anmodningskode").fill(code()); rp.get_by_role("button", name="Fortsæt").click()
    rp.get_by_label("Dit mobilnummer").fill("22334455"); rp.get_by_role("button", name="Vis anmodningen").click()
    rp.get_by_role("button", name="Bekræft med MitID").click(); rp.get_by_role("button", name="Bekræft med MitID").click()
    rp.wait_for_url("**/test-mitid-dev**"); rp.get_by_role("button", name="Peter Holm Jensen").click()
    rp.get_by_text("Tak! Du har bekræftet dig.").wait_for(); print("recipient ok")
    pg.goto(B+"/app"); pg.get_by_text("har bekræftet sig").first.click()
    pg.get_by_text("I har begge bekræftet jer").wait_for()
    pg.get_by_role("button", name="Kontrollér kvitteringen").click(); pg.get_by_text("Kvitteringen er ægte og uændret.").wait_for(); print("receipt ok")
    pg.goto(B+"/app/profil"); pg.get_by_role("button", name="Log ud").click(); pg.wait_for_url(B+"/"); print("logout ok")
    br.close()
print("errors:", errs)
