; ============================================================
; QDeploy 内置 Inno Setup 模板
;
; 打包阶段 QDeploy 在工作目录里写两个文件，然后调 ISCC：
;   <应用名>.iss       QDeploy 生成：6 个 #define + 一行 #include
;   common_setup.iss   本文件（QDeploy 从 exe 里写出来）
;
; 本文件只认下面 6 个 define，值全部由 QDeploy 算好、校验过，模板自己不再推导默认值：
;   AppName     应用名（= exe 名去掉 .exe = 暂存目录名）
;   AppGuid     36 位 GUID，不带花括号
;   AppVersion  短版本号；决定安装包文件名
;   SourceDir   暂存目录绝对路径，里面有 exe 和全部要打包的文件
;   OutputDir   安装包输出目录绝对路径
;   IsUpgrade   1 = 升级模式：先卸载旧版，装进不带版本号的固定目录；再装同一版本也只更新。
;                   已安装版本更旧且纯双击时自动以 /SILENT 重启自身完成静默升级。
;               0 = 保留模式：每个版本一个 <应用名>\<版本> 目录并存，只卸载同版本，不自动静默。
;
; 安装包必须叫 "<AppName> <AppVersion> Installer.exe"。QDeploy 靠这个文件名判断本次
; 是否成功，所以 OutputBaseFilename 不能改。
; ============================================================

#define AppExeName AppName + ".exe"

[Setup]
; ISPP 的 {#AppGuid} 只输出裸 GUID，替换时还会吃掉结尾的 }：这里写三个 { 两个 }，
; 预处理后才是 Inno 要的 AppId={{GUID}（两个 { 是 Inno 的转义，AppId 值仍是 {GUID}）。
AppId={{{#AppGuid}}
AppName={#AppName}
AppVersion={#AppVersion}
AppVerName={#AppName}
AppPublisher=Chengdu Chuangkesheng Electronic Technology Co., Ltd.
AppPublisherURL=https://www.cdcks.net/
AppSupportURL=https://www.cdcks.net/
AppUpdatesURL=https://www.cdcks.net/
DefaultDirName={code:GetDefaultDirName}
UninstallDisplayIcon={app}\{#AppExeName}
; 64 位 Windows 与 Windows 11 on Arm；32 位系统不在支持范围
ArchitecturesAllowed=x64compatible
ArchitecturesInstallIn64BitMode=x64compatible
; Inno Setup 7 起安装程序本体也编成 64 位（高熵 ASLR）；6.x 没有这条指令
#if VER >= EncodeVer(7,0,0)
SetupArchitecture=x64
#endif
DisableProgramGroupPage=yes
; 按当前用户安装，不弹 UAC
PrivilegesRequired=lowest
OutputDir={#OutputDir}
OutputBaseFilename={#AppName} {#AppVersion} Installer
SolidCompression=yes
WizardStyle=modern windows11
UsePreviousAppDir=no
; 只出中文界面，不弹语言选择框
ShowLanguageDialog=no

[Languages]
; Inno Setup 7 起自带官方简体中文；6.x 需自行放入 Languages\ 目录
Name: "cn"; MessagesFile: "compiler:Languages\ChineseSimplified.isl"

[Tasks]
Name: "desktopicon"; Description: "{cm:CreateDesktopIcon}"; GroupDescription: "{cm:AdditionalIcons}";

[Files]
; 暂存目录里的一切都进安装目录；MinGW 运行库已由部署阶段拷好，这里没有 VC 运行库要处理
Source: "{#SourceDir}\*"; DestDir: "{app}"; Flags: ignoreversion recursesubdirs createallsubdirs

[Icons]
#if IsUpgrade
; 升级模式装进固定目录，快捷方式也不带版本号，升级时原地覆盖
Name: "{autoprograms}\{#AppName}"; Filename: "{app}\{#AppExeName}"
Name: "{autodesktop}\{#AppName}"; Filename: "{app}\{#AppExeName}"; Tasks: desktopicon
#else
; 保留模式每版一个版本目录，快捷方式带版本号以便区分
Name: "{autoprograms}\{#AppName} {#AppVersion}"; Filename: "{app}\{#AppExeName}"
Name: "{autodesktop}\{#AppName} {#AppVersion}"; Filename: "{app}\{#AppExeName}"; Tasks: desktopicon
#endif

[Code]
#if IsUpgrade
{ 内建 Exec/ShellExec 在安装开始前不能重新执行 Setup 自身，这里直接调 shell32。 }
function ShellExecuteW(hwnd: HWND; lpOperation: String; lpFile: String;
  lpParameters: String; lpDirectory: String; nShowCmd: Integer): THandle;
  external 'ShellExecuteW@shell32.dll stdcall';
#endif

{ 卸载会删掉注册表里的安装记录，所以先把旧安装位置记下来，安装目录推导靠它。 }
var
  CapturedInstallLocation: String;
#if IsUpgrade
  InstalledVersion: String;
#endif

#if IsUpgrade
{ 读旧安装的 DisplayVersion；读不到返回空串，后续版本比较视为无效、不自动静默。 }
function ReadInstalledVersion(): String;
var
  SubKey: String;
  Version: String;
begin
  Result := '';
  SubKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{' + '{#AppGuid}' + '}_is1';

  if RegQueryStringValue(HKCU, SubKey, 'DisplayVersion', Version) then
  begin
    Result := Trim(Version);
    Exit;
  end;
  if RegQueryStringValue(HKLM64, SubKey, 'DisplayVersion', Version) then
  begin
    Result := Trim(Version);
    Exit;
  end;
  if RegQueryStringValue(HKLM, SubKey, 'DisplayVersion', Version) then
    Result := Trim(Version);
end;

{ 从 P 读一个纯数字版本段并去掉前导零；P 已越过末尾视为缺段 0。非法字符/尾点返回 False。 }
function ReadVersionPart(S: String; var P: Integer; var Digits: String): Boolean;
var
  StartPos: Integer;
begin
  Result := False;
  Digits := '';
  if P > Length(S) then
  begin
    Digits := '0';
    Result := True;
    Exit;
  end;

  StartPos := P;
  while (P <= Length(S)) and (S[P] >= '0') and (S[P] <= '9') do
    P := P + 1;
  if P = StartPos then
    Exit;

  while (StartPos < P) and (S[StartPos] = '0') do
    StartPos := StartPos + 1;
  if StartPos = P then
    Digits := '0'
  else
    Digits := Copy(S, StartPos, P - StartPos);

  if P <= Length(S) then
  begin
    if S[P] <> '.' then
      Exit;
    P := P + 1;
    if P > Length(S) then
      Exit;
  end;
  Result := True;
end;

{ A 旧于 B 返回 -1，相等 0，A 新于 B 返回 1，任一无法解析返回 2。
  按数字段比较，缺段按 0：1.2.9 < 1.2.10，1.2 = 1.2.0；去掉前导零再比长度，不溢出。 }
function CompareVersionStrings(A, B: String): Integer;
var
  PA, PB: Integer;
  VA, VB: String;
begin
  Result := 2;
  if (A = '') or (B = '') then
    Exit;

  PA := 1;
  PB := 1;
  Result := 0;
  while (PA <= Length(A)) or (PB <= Length(B)) do
  begin
    if not ReadVersionPart(A, PA, VA) then
    begin
      Result := 2;
      Exit;
    end;
    if not ReadVersionPart(B, PB, VB) then
    begin
      Result := 2;
      Exit;
    end;
    if Length(VA) <> Length(VB) then
    begin
      if Length(VA) < Length(VB) then
        Result := -1
      else
        Result := 1;
      Exit;
    end;
    if VA <> VB then
    begin
      if VA < VB then
        Result := -1
      else
        Result := 1;
      Exit;
    end;
  end;
end;
#endif

procedure SplitCommandLine(CommandLine: String; var ExePath: String; var Params: String);
var
  P: Integer;
begin
  CommandLine := Trim(CommandLine);

  if Copy(CommandLine, 1, 1) = '"' then
  begin
    Delete(CommandLine, 1, 1);
    P := Pos('"', CommandLine);
    ExePath := Copy(CommandLine, 1, P - 1);
    Params := Trim(Copy(CommandLine, P + 1, MaxInt));
  end
  else
  begin
    P := Pos(' ', CommandLine);
    if P > 0 then
    begin
      ExePath := Copy(CommandLine, 1, P - 1);
      Params := Trim(Copy(CommandLine, P + 1, MaxInt));
    end
    else
    begin
      ExePath := CommandLine;
      Params := '';
    end;
  end;
end;

{ 旧安装记录的 InstallLocation；去掉尾部斜杠，免得拼目录时多出一层空路径。 }
function ReadInstallLocation(): String;
var
  SubKey: String;
  InstallLocation: String;
begin
  SubKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{' + '{#AppGuid}' + '}_is1';

  { 依次尝试 HKCU → HKLM64 → HKLM，查找任意版本的旧安装记录 }
  if not RegQueryStringValue(HKCU, SubKey, 'InstallLocation', InstallLocation) then
    if not RegQueryStringValue(HKLM64, SubKey, 'InstallLocation', InstallLocation) then
      RegQueryStringValue(HKLM, SubKey, 'InstallLocation', InstallLocation);

  StringChangeEx(InstallLocation, '/', '\', True);
  while (Length(InstallLocation) > 1) and (InstallLocation[Length(InstallLocation)] = '\') do
    Delete(InstallLocation, Length(InstallLocation), 1);

  Result := InstallLocation;
end;

{ 判断路径最后一段是不是版本号目录，如 1.1.5 / v1.1.5；SATB 这类名字不算。 }
function LooksLikeVersion(Seg: String): Boolean;
var
  I: Integer;
  Dots: Integer;
  C: Char;
begin
  Result := False;
  if Seg = '' then
    Exit;
  if (Seg[1] = 'v') or (Seg[1] = 'V') then
    Delete(Seg, 1, 1);
  if Seg = '' then
    Exit;
  if (Seg[1] < '0') or (Seg[1] > '9') then
    Exit;

  Dots := 0;
  for I := 1 to Length(Seg) do
  begin
    C := Seg[I];
    if C = '.' then
      Inc(Dots)
    else if (C < '0') or (C > '9') then
      Exit;
  end;
  Result := Dots > 0;
end;

function TryUninstallPrevious(RootKey: Integer): Boolean;
var
  SubKey: String;
  InstalledVersion: String;
  QuietUninstallString: String;
  ExePath: String;
  Params: String;
  ResultCode: Integer;
begin
  Result := True;

  SubKey := 'Software\Microsoft\Windows\CurrentVersion\Uninstall\{' + '{#AppGuid}' + '}_is1';

  if not RegQueryStringValue(RootKey, SubKey, 'DisplayVersion', InstalledVersion) then
    Exit;

  { 保留模式只卸载同版本；升级模式卸载任意旧版本 }
  if ({#IsUpgrade} = 0) and (InstalledVersion <> '{#AppVersion}') then
    Exit;

  if not RegQueryStringValue(RootKey, SubKey, 'QuietUninstallString', QuietUninstallString) then
  begin
    if not RegQueryStringValue(RootKey, SubKey, 'UninstallString', QuietUninstallString) then
    begin
      MsgBox('检测到已安装旧版本，但未找到卸载程序。安装将停止。', mbError, MB_OK);
      Result := False;
      Exit;
    end;
  end;

  SplitCommandLine(QuietUninstallString, ExePath, Params);

  if Pos('/SILENT', UpperCase(Params)) = 0 then
    Params := Params + ' /VERYSILENT /SUPPRESSMSGBOXES /NORESTART';

  if not Exec(ExePath, Params, '', SW_HIDE, ewWaitUntilTerminated, ResultCode) then
  begin
    MsgBox('卸载旧版本失败，安装将停止。', mbError, MB_OK);
    Result := False;
    Exit;
  end;

  if ResultCode <> 0 then
  begin
    MsgBox('卸载旧版本未成功完成，退出码：' + IntToStr(ResultCode) + '。安装将停止。', mbError, MB_OK);
    Result := False;
    Exit;
  end;
end;

function InitializeSetup(): Boolean;
begin
  Result := True;

  { 必须在卸载之前读：卸载会删掉注册表记录 }
  CapturedInstallLocation := ReadInstallLocation();

#if IsUpgrade
  { 已装版本更旧且是纯双击：先以 /SILENT 重启自身（保留进度窗口），外层不碰旧版。
    同版本/更旧版本、版本无法解析、已有参数或本实例已静默时都继续走正常流程。 }
  InstalledVersion := ReadInstalledVersion();
  if (not WizardSilent()) and (ParamCount = 0)
    and (CapturedInstallLocation <> '')
    and (CompareVersionStrings(InstalledVersion, '{#AppVersion}') = -1) then
  begin
    if ShellExecuteW(0, '', ExpandConstant('{srcexe}'), '/SILENT /SP- /NORESTART', '', SW_SHOWNORMAL) > 32 then
    begin
      Result := False;
      Exit;
    end;
  end;
#endif

  { 当前用户安装记录 }
  if not TryUninstallPrevious(HKCU) then
  begin
    Result := False;
    Exit;
  end;

  { 64 位系统级安装记录 }
  if not TryUninstallPrevious(HKLM64) then
  begin
    Result := False;
    Exit;
  end;

  { 兼容 32 位注册表视图 }
  if not TryUninstallPrevious(HKLM) then
  begin
    Result := False;
    Exit;
  end;
end;

function GetDefaultDirName(Param: String): String;
var
  BaseDir: String;
  LastSlash: Integer;
  Leaf: String;
begin
  BaseDir := CapturedInstallLocation;

  if BaseDir <> '' then
  begin
    LastSlash := RPos('\', BaseDir);
    if LastSlash > 0 then
      Leaf := Copy(BaseDir, LastSlash + 1, MaxInt)
    else
      Leaf := BaseDir;

    if {#IsUpgrade} = 1 then
    begin
      { 升级模式：装进不带版本号的固定目录。旧路径最后一段是版本号时退到父目录，
        例：C:\Program Files\SATB\1.1.5 或 ...\v1.1.5 → C:\Program Files\SATB }
      if (LastSlash > 0) and LooksLikeVersion(Leaf) then
        Result := Copy(BaseDir, 1, LastSlash - 1)
      else
        Result := BaseDir;
    end
    else
    begin
      { 保留模式：每版一个兄弟版本目录。旧路径最后一段已经是版本号时退到父目录再拼；
        旧路径是固定目录（从升级模式切回来）时就拼在它下面，别跑到上一级去 }
      if (LastSlash > 0) and LooksLikeVersion(Leaf) then
        Result := Copy(BaseDir, 1, LastSlash - 1) + '\{#AppVersion}'
      else
        Result := BaseDir + '\{#AppVersion}';
    end;
  end
  else if {#IsUpgrade} = 1 then
    Result := ExpandConstant('{autopf}') + '\{#AppName}'
  else
    Result := ExpandConstant('{autopf}') + '\{#AppName}\{#AppVersion}';
end;