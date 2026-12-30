#ifndef AppVersion
  #error Pass the application version with /DAppVersion=...
#endif
[Setup]
AppId={{ABE7A3BD-509F-4DA9-8BA7-A175A5142C9F}
AppName=BAI Browser
AppVersion={#AppVersion}
VersionInfoVersion={#AppVersion}.0
AppPublisher=Aksharma127
AppPublisherURL=https://github.com/Aksharma127/Headless_BAI_orignal
AppUpdatesURL=https://github.com/Aksharma127/Headless_BAI_orignal/releases
PrivilegesRequired=lowest
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
MinVersion=10.0
DefaultDirName={localappdata}\Programs\BAI Browser
DisableProgramGroupPage=yes
UninstallDisplayIcon={app}\BAI Browser.exe
SetupIconFile=browser.ico
OutputBaseFilename=BAI-Browser-{#AppVersion}-Windows-x64-Setup
WizardStyle=modern
Compression=lzma2
SolidCompression=yes
OutputDir=dist
[Tasks]
Name: desktopicon; Description: "Create a desktop shortcut"; Flags: unchecked
[Files]
Source: "dist\portable\BAI Browser\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs
[Icons]
Name: "{userprograms}\BAI Browser"; Filename: "{app}\BAI Browser.exe"
Name: "{userdesktop}\BAI Browser"; Filename: "{app}\BAI Browser.exe"; Tasks: desktopicon
[Run]
Filename: "{app}\BAI Browser.exe"; Description: "Open BAI Browser"; Flags: nowait postinstall skipifsilent unchecked
